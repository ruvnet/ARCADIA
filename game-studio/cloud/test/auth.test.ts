import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { issueSession, verifySession } from "../src/auth/session";
import worker from "../src/index";
import { api, BASE, errorCode, login, openSocket, unique } from "./helpers";

/** Calls the Worker's handler directly with altered bindings (for flags that are fixed per deployment). */
function withEnv(overrides: Record<string, unknown>, path: string, init: RequestInit = {}): Promise<Response> {
	return worker.fetch(new Request(`${BASE}${path}`, init), { ...env, ...overrides } as Env, createExecutionContext());
}

const b64url = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

describe("dev login", () => {
	it("issues a session and maps a name to one stable account", async () => {
		const name = unique("Ada");
		const first = await login(name);
		const again = await login(name);
		const other = await login(unique("Grace"));
		expect(first.token.split(".")).toHaveLength(3);
		expect(again.account.id).toBe(first.account.id);
		expect(other.account.id).not.toBe(first.account.id);

		const me = await api("/api/me", { token: first.token });
		expect(me.status).toBe(200);
		const body = (await me.json()) as { account: { id: string; name: string }; session: { provider: string } };
		expect(body.account).toMatchObject({ id: first.account.id, name });
		expect(body.session.provider).toBe("dev");
	});

	it("validates the name", async () => {
		expect((await api("/api/dev/login", { json: {} })).status).toBe(400);
		expect((await api("/api/dev/login", { json: { name: "   " } })).status).toBe(400);
		expect((await api("/api/dev/login", { json: { name: "<script>" } })).status).toBe(400);
		expect((await api("/api/dev/login", { json: { name: "x".repeat(65) } })).status).toBe(400);
		expect((await api("/api/dev/login", { method: "GET" })).status).toBe(405);
	});

	it("does not exist when the DEV_AUTH flag is off", async () => {
		const response = await withEnv({ DEV_AUTH: "false" }, "/api/dev/login", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ name: "anyone" }),
		});
		expect(response.status).toBe(404);
		const health = (await (await withEnv({ DEV_AUTH: "false" }, "/api/health")).json()) as { auth: string[] };
		expect(health.auth).toEqual([]);
	});

	it("refuses a public hostname even with the flag on", async () => {
		const response = await api("/api/dev/login", { json: { name: "anyone" }, base: "https://arcadia.example.com" });
		expect(response.status).toBe(404);
		const local = (await (await api("/api/health")).json()) as { ok: boolean; auth: string[] };
		expect(local).toMatchObject({ ok: true, auth: ["dev"] });
		const remote = (await (await api("/api/health", { base: "https://arcadia.example.com" })).json()) as { auth: string[] };
		expect(remote.auth).toEqual([]);
	});
});

describe("sessions", () => {
	it("rejects missing, malformed and tampered tokens", async () => {
		const { token } = await login();
		expect((await api("/api/me")).status).toBe(401);
		expect((await api("/api/me")).headers.get("www-authenticate")).toContain("Bearer");
		expect((await api("/api/me", { token: "not-a-token" })).status).toBe(401);
		expect((await api("/api/me", { headers: { authorization: `Basic ${token}` } })).status).toBe(401);

		const [header, payload, signature] = token.split(".") as [string, string, string];
		const claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
		const forgedPayload = b64url({ ...claims, sub: crypto.randomUUID() });
		expect((await api("/api/me", { token: `${header}.${forgedPayload}.${signature}` })).status).toBe(401);
		expect((await api("/api/me", { token: `${header}.${payload}.${signature.slice(0, -2)}AA` })).status).toBe(401);
		// "alg: none" and unsigned tokens.
		expect((await api("/api/me", { token: `${b64url({ alg: "none", typ: "JWT" })}.${payload}.` })).status).toBe(401);
		expect((await api("/api/me", { token: `${header}.${payload}.` })).status).toBe(401);
	});

	it("rejects tokens signed with another secret and expired tokens", async () => {
		const { account } = await login();
		const full = { id: account.id, name: account.name, plan: "free", createdAt: Date.now() };
		const foreign = await issueSession({ ...env, SESSION_SECRET: "another-secret-another-secret-another!" } as Env, full, "dev");
		expect((await api("/api/me", { token: foreign.token })).status).toBe(401);

		const old = await issueSession(env, full, "dev", Date.now() - 30 * 24 * 3600 * 1000);
		expect(await verifySession(env, old.token)).toBeNull();
		expect((await api("/api/me", { token: old.token })).status).toBe(401);

		const fresh = await issueSession(env, full, "dev");
		expect(await verifySession(env, fresh.token)).toMatchObject({ accountId: account.id, provider: "dev" });
	});

	it("fails closed when SESSION_SECRET is missing or short", async () => {
		const { token } = await login();
		const response = await withEnv({ SESSION_SECRET: "short" }, "/api/me", { headers: { authorization: `Bearer ${token}` } });
		expect(response.status).toBe(500);
		expect(await errorCode(response)).toBe("server_misconfigured");
	});

	it("accepts the token as a WebSocket subprotocol and echoes only the protocol name", async () => {
		const { token } = await login();
		const room = unique("auth-room");
		const refused = await openSocket(`/api/rooms/${room}/ws`, null);
		expect(refused.response.status).toBe(401);

		const { response, socket } = await openSocket(`/api/rooms/${room}/ws`, null, { "sec-websocket-protocol": `arcadia.v1, arcadia.auth.${token}` });
		expect(response.status).toBe(101);
		expect(response.headers.get("sec-websocket-protocol")).toBe("arcadia.v1");
		expect((await socket!.next((m) => m.type === "welcome")).you.name).toBeTruthy();
		socket!.close();
	});

	it("every /api route except health and dev login needs a session", async () => {
		const id = crypto.randomUUID();
		const paths: [string, string][] = [
			["GET", "/api/me"],
			["GET", "/api/projects"],
			["POST", "/api/projects"],
			["GET", `/api/projects/${id}`],
			["PATCH", `/api/projects/${id}`],
			["DELETE", `/api/projects/${id}`],
			["GET", `/api/projects/${id}/world`],
			["POST", `/api/projects/${id}/patch`],
			["GET", `/api/projects/${id}/ops`],
			["GET", `/api/projects/${id}/checkpoints`],
			["POST", `/api/projects/${id}/checkpoints`],
			["POST", `/api/projects/${id}/checkpoints/1/restore`],
			["DELETE", `/api/projects/${id}/checkpoints/1`],
			["GET", `/api/projects/${id}/live`],
			["GET", `/api/projects/${id}/assets`],
			["POST", `/api/projects/${id}/assets`],
			["POST", `/api/projects/${id}/audio`],
			["GET", `/api/projects/${id}/assets/${id}`],
			["DELETE", `/api/projects/${id}/assets/${id}`],
			["GET", "/api/catalog"],
			["POST", `/api/projects/${id}/chat`],
			["GET", `/api/projects/${id}/chat`],
			["GET", `/api/projects/${id}/publish`],
			["POST", `/api/projects/${id}/publish`],
			["DELETE", `/api/projects/${id}/publish`],
			["GET", "/api/pulse/search?q=x"],
			["POST", "/api/pulse/plan"],
			["GET", "/api/rooms/lobby"],
			["GET", "/api/rooms/lobby/ws"],
		];
		for (const [method, path] of paths) {
			const response = await api(path, { method });
			expect(response.status, `${method} ${path}`).toBe(401);
		}
		expect((await api("/api/nope")).status).toBe(404);
	});
});

describe("sessions for accounts that no longer exist", () => {
	it("answers 401 instead of failing", async () => {
		const ghost = await issueSession(env, { id: crypto.randomUUID(), name: "ghost", plan: "free", createdAt: Date.now() }, "dev");
		const me = await api("/api/me", { token: ghost.token });
		expect(me.status).toBe(401);
		expect(await errorCode(me)).toBe("account_not_found");
		const create = await api("/api/projects", { token: ghost.token, json: { name: "orphan" } });
		expect(create.status).toBe(401);
		expect(await errorCode(create)).toBe("account_not_found");
		expect(((await (await api("/api/projects", { token: ghost.token })).json()) as { projects: unknown[] }).projects).toEqual([]);
	});
});
