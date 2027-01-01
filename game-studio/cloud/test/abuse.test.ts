import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { AccountDO } from "../src/do/account";
import { originAllowed } from "../src/http";
import { accountObject, api, createProject, errorCode, login, openSocket, pngBytes, unique, upload } from "./helpers";

describe("per-account rate limiting (hard, in the account's Durable Object)", () => {
	it("allows the burst, then answers 429 with Retry-After, per account", async () => {
		const user = await login();
		const other = await login();
		// No refill, so the numbers below are exact regardless of how fast the test runs.
		await accountObject(user.account.id).setLimits({ ratePerMinute: 0, rateBurst: 5 });

		for (let i = 1; i <= 5; i++) expect((await api("/api/projects", { token: user.token })).status, `request ${i}`).toBe(200);
		const limited = await api("/api/projects", { token: user.token });
		expect(limited.status).toBe(429);
		expect(await limited.json()).toMatchObject({ error: { code: "rate_limited" } });
		expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);

		// A limited request never reaches its handler.
		const blocked = await api("/api/projects", { token: user.token, json: { name: "should not exist" } });
		expect(blocked.status).toBe(429);
		// Other accounts are not affected.
		expect((await api("/api/projects", { token: other.token })).status).toBe(200);
		// Lifting the limit restores access, and shows nothing was created meanwhile.
		await accountObject(user.account.id).setLimits(null);
		expect(((await (await api("/api/projects", { token: user.token })).json()) as any).projects).toEqual([]);
	});

	it("refills over time and survives eviction of the object", async () => {
		const user = await login();
		const stub = accountObject(user.account.id);
		await stub.setLimits({ ratePerMinute: 6, rateBurst: 3 });
		const t0 = 1_800_000_000_000;

		await runInDurableObject(stub, (account: AccountDO) => {
			expect(account.hit(1, t0)).toMatchObject({ allowed: true, remaining: 2, limit: 3 });
			expect(account.hit(1, t0)).toMatchObject({ allowed: true, remaining: 1 });
			expect(account.hit(1, t0)).toMatchObject({ allowed: true, remaining: 0 });
			// 6 per minute = one every 10 seconds.
			expect(account.hit(1, t0 + 1000)).toMatchObject({ allowed: false, retryAfterSeconds: 9 });
			expect(account.hit(1, t0 + 10_000)).toMatchObject({ allowed: true, remaining: 0 });
			expect(account.hit(1, t0 + 10_500)).toMatchObject({ allowed: false });
		});

		// The bucket is in storage, not just memory: dropping the object does not hand out a new burst.
		await evictDurableObject(stub);
		await runInDurableObject(stub, (account: AccountDO) => {
			expect(account.hit(1, t0 + 11_000)).toMatchObject({ allowed: false });
			// A long pause refills to the burst size and no further.
			expect(account.hit(1, t0 + 3_600_000)).toMatchObject({ allowed: true, remaining: 2 });
		});
	});

	it("weighs routes by cost", async () => {
		const user = await login();
		const project = await createProject(user.token);
		await accountObject(user.account.id).setLimits({ ratePerMinute: 0, rateBurst: 12 });

		// Uploads cost 5 each: two fit, then 2 units are left.
		expect((await upload(user.token, project.id, "a.png", "image/png", pngBytes(64))).status).toBe(201);
		const second = await upload(user.token, project.id, "b.png", "image/png", pngBytes(64));
		expect(second.status).toBe(201);
		const { asset } = (await second.json()) as any;
		expect((await upload(user.token, project.id, "c.png", "image/png", pngBytes(64))).status).toBe(429);

		// Asset reads cost a quarter: eight of them fit into the 2 units that are left.
		for (let i = 1; i <= 8; i++) {
			const response = await api(`/api/projects/${project.id}/assets/${asset.id}`, { token: user.token });
			expect(response.status, `read ${i}`).toBe(200);
			await response.arrayBuffer();
		}
		expect((await api(`/api/projects/${project.id}/assets/${asset.id}`, { token: user.token })).status).toBe(429);
		// WebSocket upgrades are counted like any other request.
		expect((await openSocket(`/api/projects/${project.id}/live`, user.token)).response.status).toBe(429);
		expect((await openSocket(`/api/rooms/${unique("r")}/ws`, user.token)).response.status).toBe(429);
	});

	it("does not charge an account for requests that fail authentication", async () => {
		const user = await login();
		await accountObject(user.account.id).setLimits({ ratePerMinute: 0, rateBurst: 2 });
		for (let i = 0; i < 10; i++) expect((await api("/api/projects", { token: `${user.token}x` })).status).toBe(401);
		expect((await api("/api/projects", { token: user.token })).status).toBe(200);
		expect((await api("/api/projects", { token: user.token })).status).toBe(200);
		expect((await api("/api/projects", { token: user.token })).status).toBe(429);
	});

	it("uses the configured defaults for accounts without a plan", async () => {
		const user = await login();
		const me = (await (await api("/api/me", { token: user.token })).json()) as any;
		expect(me.limits).toMatchObject({ ratePerMinute: 600, rateBurst: 240 });
	});
});

describe("request size caps", () => {
	it("caps JSON bodies, with or without a declared length", async () => {
		const user = await login();
		const project = await createProject(user.token);
		// Test configuration: 8 KiB for ordinary JSON routes.
		const big = { name: "ok", description: "d".repeat(9 * 1024) };
		const declared = await api(`/api/projects/${project.id}`, { token: user.token, method: "PATCH", json: big });
		expect(declared.status).toBe(413);
		expect(await declared.json()).toMatchObject({ error: { code: "body_too_large", maxBytes: 8 * 1024 } });

		// The same body sent as a stream carries no Content-Length; it is counted while being read.
		const bytes = new TextEncoder().encode(JSON.stringify(big));
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				for (let offset = 0; offset < bytes.byteLength; offset += 1024) controller.enqueue(bytes.slice(offset, offset + 1024));
				controller.close();
			},
		});
		const streamed = await api(`/api/projects/${project.id}`, { token: user.token, method: "PATCH", body: stream, headers: { "content-type": "application/json" } });
		expect(streamed.status).toBe(413);
		expect(await errorCode(streamed)).toBe("body_too_large");

		expect((await api("/api/dev/login", { json: { name: "x", padding: "p".repeat(9 * 1024) } })).status).toBe(413);
		expect(((await (await api(`/api/projects/${project.id}`, { token: user.token })).json()) as any).project.description).toBe("");
	});

	it("rejects over-long URLs", async () => {
		const user = await login();
		const response = await api(`/api/pulse/search?q=${"a".repeat(5000)}`, { token: user.token });
		expect(response.status).toBe(414);
	});
});

describe("CORS allow-list", () => {
	it("matches exact origins, any-port entries and subdomain wildcards, and nothing else", () => {
		const list = ["https://studio.example.test", "http://localhost:*", "https://*.preview.example.test", "https://app.example.test:8443"];
		for (const origin of [
			"https://studio.example.test",
			"http://localhost:5173",
			"http://localhost",
			"https://pr-12.preview.example.test",
			"https://a.b.preview.example.test",
			"https://app.example.test:8443",
		]) {
			expect(originAllowed(origin, list), origin).toBe(true);
		}
		for (const origin of [
			"http://studio.example.test", // wrong scheme
			"https://studio.example.test:444", // wrong port
			"https://studio.example.test.evil.example", // suffix trick
			"https://evilstudio.example.test",
			"https://preview.example.test", // wildcard needs a subdomain
			"https://evil-preview.example.test",
			"https://x.preview.example.test.evil.example",
			"https://localhost:5173", // entry is http only
			"https://app.example.test",
			"null",
			"",
			"https://studio.example.test/path",
		]) {
			expect(originAllowed(origin, list), origin).toBe(false);
		}
		// There is no allow-everything entry.
		expect(originAllowed("https://anything.example", ["*"])).toBe(false);
	});

	it("serves allowed origins, refuses others, and treats requests without an Origin as non-browser", async () => {
		const user = await login();
		const allowed = await api("/api/me", { token: user.token, headers: { origin: "https://studio.example.test" } });
		expect(allowed.status).toBe(200);
		expect(allowed.headers.get("access-control-allow-origin")).toBe("https://studio.example.test");
		expect(allowed.headers.get("access-control-allow-credentials")).toBeNull();

		for (const origin of ["http://localhost:5173", "https://pr-7.preview.example.test", "http://localhost"]) {
			expect((await api("/api/me", { token: user.token, headers: { origin } })).status, origin).toBe(200);
		}

		for (const origin of ["https://evil.example", "null", "https://studio.example.test.evil.example"]) {
			const refused = await api("/api/me", { token: user.token, headers: { origin } });
			expect(refused.status, origin).toBe(403);
			expect(await errorCode(refused)).toBe("origin_not_allowed");
			expect(refused.headers.get("access-control-allow-origin")).toBeNull();
		}

		// Errors for an allowed origin still carry the header, so the studio can read them.
		const error = await api(`/api/projects/${crypto.randomUUID()}`, { token: user.token, headers: { origin: "https://studio.example.test" } });
		expect(error.status).toBe(404);
		expect(error.headers.get("access-control-allow-origin")).toBe("https://studio.example.test");
		const unauthorized = await api("/api/me", { headers: { origin: "https://studio.example.test" } });
		expect(unauthorized.status).toBe(401);
		expect(unauthorized.headers.get("access-control-allow-origin")).toBe("https://studio.example.test");

		// curl, servers and native apps send no Origin; the session is what protects the API.
		expect((await api("/api/me", { token: user.token })).headers.get("access-control-allow-origin")).toBeNull();
	});

	it("answers preflight requests for allowed origins only", async () => {
		const preflight = (origin: string) =>
			api("/api/projects", { method: "OPTIONS", headers: { origin, "access-control-request-method": "POST", "access-control-request-headers": "authorization,content-type" } });
		const ok = await preflight("https://studio.example.test");
		expect(ok.status).toBe(204);
		expect(ok.headers.get("access-control-allow-origin")).toBe("https://studio.example.test");
		expect(ok.headers.get("access-control-allow-methods")).toContain("PATCH");
		expect(ok.headers.get("access-control-allow-headers")).toContain("content-type");
		expect(ok.headers.get("access-control-max-age")).toBe("600");

		const refused = await preflight("https://evil.example");
		expect(refused.status).toBe(403);
		expect(refused.headers.get("access-control-allow-origin")).toBeNull();
	});

	it("applies the allow-list to WebSocket handshakes, which CORS itself does not cover", async () => {
		const user = await login();
		const room = unique("ws-origin");
		const evil = await openSocket(`/api/rooms/${room}/ws`, user.token, { origin: "https://evil.example" });
		expect(evil.response.status).toBe(403);
		expect(evil.socket).toBeNull();
		const good = await openSocket(`/api/rooms/${room}/ws`, user.token, { origin: "https://studio.example.test" });
		expect(good.response.status).toBe(101);
		good.socket!.close();
	});

	it("leaves the public surface open to every origin", async () => {
		const response = await api("/play/nothing-published-here", { headers: { origin: "https://evil.example" } });
		expect(response.status).toBe(404);
		expect(response.headers.get("access-control-allow-origin")).toBe("*");
	});
});

describe("response hygiene", () => {
	it("marks API responses as uncacheable, typed and traceable", async () => {
		const user = await login();
		const response = await api("/api/me", { token: user.token });
		expect(response.headers.get("cache-control")).toBe("no-store");
		expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
		expect(response.headers.get("x-content-type-options")).toBe("nosniff");
		expect(response.headers.get("x-request-id")).toBeTruthy();
		const wrong = await api("/api/me", { token: user.token, method: "DELETE" });
		expect(wrong.status).toBe(405);
		expect(wrong.headers.get("allow")).toBe("GET");
	});
});
