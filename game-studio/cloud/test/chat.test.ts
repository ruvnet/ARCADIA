import { beforeEach, describe, expect, it, vi } from "vitest";
import { accountObject, api, createProject, errorCode, login, mockCalls, unique, type Login } from "./helpers";

let user: Login;
let project: { id: string };
beforeEach(async () => {
	user = await login();
	project = await createProject(user.token);
});

const chat = (body: unknown, who: Login = user, projectId: string = project.id) => api(`/api/projects/${projectId}/chat`, { token: who.token, json: body });
const tokensUsed = async (who: Login = user) => ((await (await api("/api/me", { token: who.token })).json()) as any).usage.tokens as number;
const bytesOf = (body: unknown) => new TextEncoder().encode(JSON.stringify(body)).byteLength;

describe("chat proxy", () => {
	it("forwards a messages request with the server's credentials, never the caller's", async () => {
		const marker = unique("fwd");
		const response = await chat({
			max_tokens: 64,
			system: "You edit game scenes.",
			messages: [{ role: "user", content: `Add a tree ${marker}` }],
			temperature: 0.2,
			tools: [{ name: "apply_patch", description: "Apply a JSON Patch", input_schema: { type: "object" } }],
			evil_field: "must not reach the model",
			metadata: { user_id: "spoofed" },
		});
		expect(response.status).toBe(200);
		const answer = (await response.json()) as any;
		expect(answer).toMatchObject({ type: "message", role: "assistant", model: "mock-claude" });
		expect(answer.content[0].text).toContain(`Add a tree ${marker}`);

		const calls = await mockCalls(marker, "ai");
		expect(calls).toHaveLength(1);
		const { headers, body } = calls[0]!;
		expect(headers["x-api-key"]).toBe("test-only-provider-key");
		expect(headers["cf-aig-authorization"]).toBe("Bearer test-only-gateway-token");
		expect(headers["anthropic-version"]).toBe("2023-06-01");
		expect(JSON.parse(headers["cf-aig-metadata"]!)).toEqual({ tenant_id: user.account.id, project_id: project.id });
		// Nothing of the caller's session travels upstream.
		expect(headers.authorization).toBeUndefined();
		expect(headers.cookie).toBeUndefined();
		expect(JSON.stringify(headers)).not.toContain(user.token);
		// Only allow-listed fields are passed on; the tenant id is set by the server.
		expect(body).toEqual({
			model: "mock-claude",
			max_tokens: 64,
			stream: false,
			system: "You edit game scenes.",
			messages: [{ role: "user", content: `Add a tree ${marker}` }],
			temperature: 0.2,
			tools: [{ name: "apply_patch", description: "Apply a JSON Patch", input_schema: { type: "object" } }],
			metadata: { user_id: user.account.id },
		});
	});

	it("streams the upstream response through unchanged", async () => {
		const marker = unique("stream");
		const response = await chat({ stream: true, max_tokens: 50, messages: [{ role: "user", content: `Tell me about ${marker} [[mock:in=40]] [[mock:out=17]]` }] });
		expect(response.status).toBe(200);
		expect(response.headers.get("content-type")).toContain("text/event-stream");
		expect(response.headers.get("cache-control")).toBe("no-store");

		// Read it as a stream: several chunks arrive, not one buffered blob.
		const reader = response.body!.getReader();
		const decoder = new TextDecoder();
		let text = "";
		let chunks = 0;
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			chunks += 1;
			text += decoder.decode(value, { stream: true });
		}
		expect(chunks).toBeGreaterThan(1);
		const events = text.split("\n").filter((line) => line.startsWith("event: ")).map((line) => line.slice(7));
		expect(events[0]).toBe("message_start");
		expect(events.at(-1)).toBe("message_stop");
		expect(events).toContain("content_block_delta");
		expect(text).toContain(": keep-alive comment");
		const deltas = text
			.split("\n")
			.filter((line) => line.startsWith("data: ") && line.includes("text_delta"))
			.map((line) => JSON.parse(line.slice(6)).delta.text)
			.join("");
		expect(deltas).toBe(`Mock reply to: Tell me about ${marker}`);

		// After the stream ends the booking is replaced by the usage the upstream reported.
		await vi.waitFor(async () => expect(await tokensUsed()).toBe(57));
		const log = (await (await api(`/api/projects/${project.id}/chat`, { token: user.token })).json()) as any;
		expect(log.messages).toHaveLength(2);
		expect(log.messages[0]).toMatchObject({ role: "assistant", content: `Mock reply to: Tell me about ${marker}`, model: "mock-claude", tokensIn: 40, tokensOut: 17 });
		expect(log.messages[1]).toMatchObject({ role: "user" });
		expect(log.messages[1].content).toContain(marker);
	});

	it("validates the request and only passes on what it can account for", async () => {
		const ok = { role: "user", content: "hi" };
		expect(await errorCode(await chat({}))).toBe("invalid_field");
		expect(await errorCode(await chat({ messages: [] }))).toBe("invalid_field");
		expect(await errorCode(await chat({ messages: [{ role: "system", content: "x" }] }))).toBe("invalid_field");
		expect(await errorCode(await chat({ messages: [ok], max_tokens: 0 }))).toBe("invalid_field");
		expect(await errorCode(await chat({ messages: [ok], model: "some-other-model" }))).toBe("model_not_allowed");
		// Content the model would fetch by itself cannot be bounded, so it is refused.
		expect(await errorCode(await chat({ messages: [{ role: "user", content: [{ type: "image", source: { type: "url", url: "https://example.com/huge.png" } }] }] }))).toBe("unsupported_content");
		expect(await errorCode(await chat({ messages: [{ role: "user", content: [{ type: "document", source: { type: "base64", data: "AAAA" } }] }] }))).toBe("unsupported_content");
		expect(await errorCode(await chat({ messages: [ok], tools: [{ type: "web_search_20250305", name: "web_search" }] }))).toBe("unsupported_tool");
		expect((await chat({ messages: [{ role: "user", content: "x".repeat(17 * 1024) }] })).status).toBe(413);
		expect((await api(`/api/projects/${project.id}/chat`, { token: user.token, method: "POST", body: "hi" })).status).toBe(415);
		expect(await tokensUsed()).toBe(0);

		// An explicitly enabled second model and an over-large max_tokens (clamped to the limit).
		const marker = unique("clamp");
		const response = await chat({ model: "mock-claude-large", max_tokens: 999_999, messages: [{ role: "user", content: marker }] });
		expect(response.status).toBe(200);
		await response.text();
		const [call] = await mockCalls(marker, "ai");
		expect(call!.body).toMatchObject({ model: "mock-claude-large", max_tokens: 4096 });
	});

	it("maps upstream failures and gives the booking back", async () => {
		const failed = await chat({ max_tokens: 100, messages: [{ role: "user", content: "[[mock:status=500]]" }] });
		expect(failed.status).toBe(502);
		expect(await failed.json()).toMatchObject({ error: { code: "upstream_error", upstreamStatus: 500, upstreamType: "api_error" } });

		const limited = await chat({ max_tokens: 100, messages: [{ role: "user", content: "[[mock:status=429]]" }] });
		expect(limited.status).toBe(429);
		expect(limited.headers.get("retry-after")).toBe("7");
		expect(await errorCode(limited)).toBe("upstream_rate_limited");

		const rejected = await chat({ max_tokens: 100, messages: [{ role: "user", content: "[[mock:status=400]]" }] });
		expect(rejected.status).toBe(400);
		expect(await errorCode(rejected)).toBe("upstream_rejected");

		const denied = await chat({ max_tokens: 100, messages: [{ role: "user", content: "[[mock:status=401]]" }] });
		expect(denied.status).toBe(502);
		expect(await denied.json()).toMatchObject({ error: { code: "upstream_auth_failed" } });

		// No tokens were used, so nothing stays charged.
		expect(await tokensUsed()).toBe(0);
		expect(((await (await api(`/api/projects/${project.id}/chat`, { token: user.token })).json()) as any).messages).toEqual([]);
	});

	it("keeps the full booking when a stream ends without reporting usage", async () => {
		const body = { stream: true, max_tokens: 200, messages: [{ role: "user", content: "[[mock:cut]] half an answer" }] };
		const response = await chat(body);
		expect(response.status).toBe(200);
		expect(await response.text()).not.toContain("message_stop");
		const booked = bytesOf(body) + 200;
		await vi.waitFor(async () => {
			const log = (await (await api(`/api/projects/${project.id}/chat`, { token: user.token })).json()) as any;
			expect(log.messages).toHaveLength(2);
		});
		expect(await tokensUsed()).toBe(booked);
	});
});

describe("daily token budget (hard check in the account's Durable Object)", () => {
	it("refuses a request that does not fit, before calling the upstream", async () => {
		await accountObject(user.account.id).setLimits({ dailyTokenBudget: 1000 });
		const marker = unique("toolarge");
		const body = { max_tokens: 2000, messages: [{ role: "user", content: marker }] };
		const response = await chat(body);
		expect(response.status).toBe(429);
		const error = ((await response.json()) as any).error;
		expect(error).toMatchObject({ code: "token_budget_exceeded", used: 0, limit: 1000, needed: bytesOf(body) + 2000 });
		expect(error.resetAt).toBeGreaterThan(Date.now());
		expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
		// The hard part: the model was never called.
		expect(await mockCalls(marker, "ai")).toEqual([]);
		expect(await tokensUsed()).toBe(0);
	});

	it("counts real usage and cuts the account off when the day's budget is spent", async () => {
		await accountObject(user.account.id).setLimits({ dailyTokenBudget: 1000 });
		const ask = (i: number) => chat({ max_tokens: 100, messages: [{ role: "user", content: `q${i} [[mock:in=200]] [[mock:out=100]]` }] });

		// Each answer really costs 300 tokens. Three fit (900); the fourth would need more than is left.
		for (let i = 1; i <= 3; i++) {
			const response = await ask(i);
			expect(response.status, `request ${i}`).toBe(200);
			await response.text();
			await vi.waitFor(async () => expect(await tokensUsed()).toBe(300 * i));
		}
		const refused = await ask(4);
		expect(refused.status).toBe(429);
		expect(await refused.json()).toMatchObject({ error: { code: "token_budget_exceeded", used: 900, limit: 1000 } });
		expect(await tokensUsed()).toBe(900);

		// A budget is per account: someone else is not affected, and neither is the rest of the API.
		const other = await login();
		const theirs = await createProject(other.token);
		const fine = await chat({ max_tokens: 100, messages: [{ role: "user", content: "hello" }] }, other, theirs.id);
		expect(fine.status).toBe(200);
		await fine.text();
		expect((await api("/api/projects", { token: user.token })).status).toBe(200);

		// Raising the plan lets the first account continue.
		await accountObject(user.account.id).setLimits({ dailyTokenBudget: 5000 });
		const again = await ask(5);
		expect(again.status).toBe(200);
		await again.text();
	});

	it("cannot be overshot by concurrent requests", async () => {
		await accountObject(user.account.id).setLimits({ dailyTokenBudget: 1000 });
		const body = (i: number) => ({ max_tokens: 300, messages: [{ role: "user", content: `race ${i} [[mock:in=100]] [[mock:out=250]]` }] });
		const booking = bytesOf(body(0)) + 300;
		// Each request books ~400 and really uses 350: a third one can never fit into 1000,
		// whether it arrives before or after the first two have been settled.
		expect(booking).toBeGreaterThan(350);
		expect(booking).toBeLessThan(500);

		const responses = await Promise.all(Array.from({ length: 8 }, (_, i) => chat(body(i))));
		const statuses = responses.map((response) => response.status);
		await Promise.all(responses.map((response) => response.text()));
		const accepted = statuses.filter((status) => status === 200).length;
		expect(statuses.filter((status) => status !== 200 && status !== 429)).toEqual([]);
		expect(accepted).toBe(2);
		await vi.waitFor(async () => expect(await tokensUsed()).toBe(700));
	});

	it("reports budget and usage in /api/me, with the default from configuration", async () => {
		const me = (await (await api("/api/me", { token: user.token })).json()) as any;
		expect(me.limits.dailyTokenBudget).toBe(100_000);
		expect(me.usage).toMatchObject({ tokens: 0, chatRequests: 0 });
		expect(me.usage.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
		const response = await chat({ max_tokens: 10, messages: [{ role: "user", content: "[[mock:in=3]] [[mock:out=4]]" }] });
		await response.text();
		await vi.waitFor(async () => expect(await tokensUsed()).toBe(7));
		const after = (await (await api("/api/me", { token: user.token })).json()) as any;
		expect(after.usage.chatRequests).toBe(1);
	});
});
