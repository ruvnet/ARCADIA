import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { api, errorCode, login, mockCalls, unique, type Login } from "./helpers";

let user: Login;
beforeAll(async () => {
	user = await login();
});

const search = (query: string, extra = "", options: { token?: string; headers?: Record<string, string> } = {}) =>
	api(`/api/pulse/search?q=${encodeURIComponent(query)}${extra}`, { token: options.token ?? user.token, headers: options.headers ?? {} });

/** Repeats the search until the background cache write has landed. */
async function untilCached(query: string, extra = "", token?: string): Promise<Response> {
	return vi.waitFor(async () => {
		const response = await search(query, extra, token ? { token } : {});
		expect(response.headers.get("x-arcadia-cache")).toBe("HIT");
		return response;
	});
}

describe("pulse proxy: search", () => {
	it("calls the Pulse MCP tool server-side and returns its result", async () => {
		const term = unique("lofi");
		const response = await search(term, "&limit=2&provider=bitmidi");
		expect(response.status).toBe(200);
		expect(response.headers.get("x-arcadia-cache")).toBe("MISS");
		const body = (await response.json()) as any;
		expect(body.tool).toBe("pulse_search_songs");
		expect(body.arguments).toEqual({ query: term, provider: "bitmidi", limit: 2 });
		// `data` is the tool's JSON, parsed for convenience; `result` is the raw MCP result.
		expect(body.data.warnings).toEqual([]);
		expect(body.data.songs).toHaveLength(2);
		expect(body.data.songs[0]).toEqual({
			id: "bitmidi:1",
			title: `Mock song 1 for "${term}"`,
			provider: "bitmidi",
			url: "https://bitmidi.com/mock-1-mid",
			rights: "Rights unverified. Check the composition and arrangement before sharing or commercial use.",
		});
		expect(body.result.content[0].type).toBe("text");

		const calls = await mockCalls(term, "pulse");
		expect(calls).toHaveLength(1);
		expect(calls[0]!.body).toEqual({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "pulse_search_songs", arguments: { query: term, provider: "bitmidi", limit: 2 } } });
		expect(calls[0]!.headers["content-type"]).toBe("application/json");
		expect(calls[0]!.headers.accept).toBe("application/json, text/event-stream");
	});

	it("never forwards the user's credentials or identity", async () => {
		const term = unique("secretive");
		const response = await search(term, "", { headers: { cookie: "session=abc; other=1", "x-forwarded-for": "203.0.113.9", "x-api-key": "users-own-key" } });
		expect(response.status).toBe(200);
		await response.text();
		const [call] = await mockCalls(term, "pulse");
		expect(call!.headers.authorization).toBeUndefined();
		expect(call!.headers.cookie).toBeUndefined();
		expect(call!.headers["x-api-key"]).toBeUndefined();
		expect(call!.headers["x-forwarded-for"]).toBeUndefined();
		const everything = JSON.stringify(call);
		expect(everything).not.toContain(user.token);
		expect(everything).not.toContain(user.account.id);
		expect(everything).not.toContain(user.account.name);
		expect(everything).not.toContain("users-own-key");
	});

	it("caches results in KV: the second identical search does not reach Pulse", async () => {
		const term = unique("Cached Song");
		const first = await search(term);
		expect(first.headers.get("x-arcadia-cache")).toBe("MISS");
		const firstBody = await first.text();

		const second = await untilCached(term);
		expect(await second.text()).toBe(firstBody);
		// Same search with different case and spacing is the same cache entry.
		const sloppy = await search(`  ${term.toUpperCase().replace(" ", "   ")} `);
		expect(sloppy.headers.get("x-arcadia-cache")).toBe("HIT");
		await sloppy.text();
		// The catalogue data is not tenant data: another account shares the cached answer.
		const other = await login();
		const theirs = await search(term, "", { token: other.token });
		expect(theirs.headers.get("x-arcadia-cache")).toBe("HIT");
		await theirs.text();
		expect(await mockCalls(term, "pulse")).toHaveLength(1);

		// Different arguments are a different search.
		const different = await search(term, "&limit=3");
		expect(different.headers.get("x-arcadia-cache")).toBe("MISS");
		await different.text();
		expect(await mockCalls(term, "pulse")).toHaveLength(2);

		const keys = await env.CACHE.list({ prefix: "pulse:v1:search:" });
		expect(keys.keys.length).toBeGreaterThanOrEqual(2);
		expect(keys.keys.every((key) => typeof key.expiration === "number")).toBe(true);
	});

	it("adds CORS headers for the studio origin only", async () => {
		const term = unique("cors");
		const allowed = await search(term, "", { headers: { origin: "https://studio.example.test" } });
		expect(allowed.status).toBe(200);
		expect(allowed.headers.get("access-control-allow-origin")).toBe("https://studio.example.test");
		expect(allowed.headers.get("vary")).toContain("Origin");
		expect(allowed.headers.get("access-control-expose-headers")).toContain("x-arcadia-cache");
		await allowed.text();

		const preflight = await api(`/api/pulse/search?q=${term}`, {
			method: "OPTIONS",
			headers: { origin: "https://studio.example.test", "access-control-request-method": "GET", "access-control-request-headers": "authorization" },
		});
		expect(preflight.status).toBe(204);
		expect(preflight.headers.get("access-control-allow-origin")).toBe("https://studio.example.test");
		expect(preflight.headers.get("access-control-allow-headers")).toContain("authorization");
		expect(preflight.headers.get("access-control-allow-methods")).toContain("GET");

		const blockedTerm = unique("blocked");
		const blocked = await search(blockedTerm, "", { headers: { origin: "https://evil.example" } });
		expect(blocked.status).toBe(403);
		expect(blocked.headers.get("access-control-allow-origin")).toBeNull();
		expect(await mockCalls(blockedTerm, "pulse")).toEqual([]);
	});

	it("validates parameters before calling upstream", async () => {
		expect((await api("/api/pulse/search", { token: user.token })).status).toBe(400);
		expect((await search("   ")).status).toBe(400);
		expect((await search("x".repeat(121))).status).toBe(400);
		expect((await search("x".repeat(120))).status).toBe(200);
		const marker = unique("invalid");
		expect((await search(marker, "&provider=napster")).status).toBe(400);
		expect((await search(marker, "&limit=0")).status).toBe(400);
		expect((await search(marker, "&limit=500")).status).toBe(400);
		expect(await mockCalls(marker, "pulse")).toEqual([]);
	});

	it("reports upstream failures as 502 and does not cache them", async () => {
		const rpcError = `upstream-error ${unique("x")}`;
		const failed = await search(rpcError);
		expect(failed.status).toBe(502);
		expect(await failed.json()).toMatchObject({ error: { code: "pulse_error", message: "mock: search backend unavailable" } });
		expect((await search(rpcError)).status).toBe(502);
		expect(await mockCalls(rpcError, "pulse")).toHaveLength(2);

		const toolError = await search(`tool-error ${unique("y")}`);
		expect(toolError.status).toBe(502);
		expect(await errorCode(toolError)).toBe("pulse_tool_error");
	});

	it("understands an answer framed as a server-sent event", async () => {
		const term = `sse-please ${unique("z")}`;
		const response = await search(term);
		expect(response.status).toBe(200);
		const data = ((await response.json()) as any).data;
		expect(data.songs).toHaveLength(3);
		// One of Pulse's own songs, as the real directory describes it.
		expect(data.songs[0]).toMatchObject({ id: "pulse:mock-1", provider: "pulse", artist: "Mock", bpm: 100, bars: 16, url: "https://pulse.ruv.io/music.html?song=pulse%3Amock-1&profile=hybrid" });
	});
});

describe("pulse proxy: plan", () => {
	it("calls pulse_lyria_plan with the given arguments and is not cached", async () => {
		const prompt = unique("tense loop for level 2");
		const plan = () => api("/api/pulse/plan", { token: user.token, json: { mode: "cloud", prompt, seconds: 60 } });
		const response = await plan();
		expect(response.status).toBe(200);
		const body = (await response.json()) as any;
		expect(body.tool).toBe("pulse_lyria_plan");
		// What the real tool answers: a link that carries the direction in its fragment, a status line and what it would cost in Pulse.
		expect(body.data).toEqual({
			url: `https://pulse.ruv.io/pro.html?studio=1&copilot=1#pulse=${encodeURIComponent(JSON.stringify({ mode: "cloud", prompt, seconds: 60 }))}`,
			status: "Review in Pulse. Nothing generated or charged.",
			credits: 19,
		});
		await (await plan()).text();

		const calls = await mockCalls(prompt, "pulse");
		expect(calls).toHaveLength(2);
		expect(calls[0]!.body.params).toEqual({ name: "pulse_lyria_plan", arguments: { mode: "cloud", prompt, seconds: 60 } });
		expect(calls[0]!.headers.authorization).toBeUndefined();
	});

	it("validates the plan request", async () => {
		const post = (json: unknown) => api("/api/pulse/plan", { token: user.token, json });
		expect((await post({})).status).toBe(400);
		expect((await post({ mode: "telepathy" })).status).toBe(400);
		expect((await post({ mode: "local", nested: { a: 1 } })).status).toBe(400);
		expect((await post({ mode: "local", list: [1, 2] })).status).toBe(400);
		expect((await post({ mode: "local", prompt: "x".repeat(701) })).status).toBe(400);
		expect((await post({ mode: "local", "bad key": "x" })).status).toBe(400);
		expect((await api("/api/pulse/plan", { token: user.token, method: "POST", body: "mode=local" })).status).toBe(415);
		expect((await api("/api/pulse/plan", { token: user.token })).status).toBe(405);
	});
});
