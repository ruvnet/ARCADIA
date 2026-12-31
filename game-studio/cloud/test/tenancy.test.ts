/**
 * Tenant isolation. Account A builds up a project with everything a project can
 * have; account B, with a perfectly valid session of its own, then tries every route
 * against A's ids. Nothing may be readable, changeable or even confirmable.
 */

import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import type { ProjectDO } from "../src/do/project";
import { api, createProject, getWorld, login, mustOpen, openSocket, patch, pngBytes, unique, upload, type Login } from "./helpers";

let alice: Login;
let bob: Login;
let project: { id: string };
let assetId: string;
let checkpointId: number;
let slug: string;

beforeAll(async () => {
	alice = await login(unique("alice"));
	bob = await login(unique("bob"));
	project = await createProject(alice.token, "Alice's secret world", { secret: "alice-only", entities: [1, 2, 3] });
	await patch(alice.token, project.id, 1, [{ op: "add", path: "/more", value: "still secret" }]);

	const uploaded = await upload(alice.token, project.id, "texture.png", "image/png", pngBytes());
	expect(uploaded.status).toBe(201);
	assetId = ((await uploaded.json()) as any).asset.id;

	const checkpoint = await api(`/api/projects/${project.id}/checkpoints`, { token: alice.token, json: { label: "alice checkpoint" } });
	checkpointId = ((await checkpoint.json()) as any).checkpoint.id;

	const chat = await api(`/api/projects/${project.id}/chat`, { token: alice.token, json: { messages: [{ role: "user", content: "alice private prompt" }] } });
	expect(chat.status).toBe(200);
	await chat.text();

	// Bob has a project of his own, so "empty account" is not what protects Alice.
	await createProject(bob.token, "Bob's world", { owner: "bob" });
});

describe("tenant isolation", () => {
	it("does not list another account's projects", async () => {
		const list = (await (await api("/api/projects", { token: bob.token })).json()) as { projects: { id: string; name: string }[] };
		expect(list.projects).toHaveLength(1);
		expect(list.projects[0]!.name).toBe("Bob's world");
		expect(JSON.stringify(list)).not.toContain(project.id);
	});

	it("answers 404 for every project route, exactly as for a project that does not exist", async () => {
		const missing = crypto.randomUUID();
		const routes: [string, string, unknown?][] = [
			["GET", ""],
			["PATCH", "", { name: "stolen" }],
			["DELETE", ""],
			["GET", "/world"],
			["POST", "/patch", { base: 2, patch: [{ op: "replace", path: "/secret", value: "bob was here" }] }],
			["GET", "/ops"],
			["GET", "/checkpoints"],
			["POST", "/checkpoints", { label: "bob's checkpoint" }],
			["POST", `/checkpoints/${checkpointId}/restore`, {}],
			["DELETE", `/checkpoints/${checkpointId}`],
			["GET", "/assets"],
			["POST", "/chat", { messages: [{ role: "user", content: "hi" }] }],
			["GET", "/chat"],
			["GET", "/publish"],
			["POST", "/publish", {}],
			["DELETE", "/publish"],
		];
		for (const [method, suffix, body] of routes) {
			const theirs = await api(`/api/projects/${project.id}${suffix}`, { token: bob.token, method, ...(body !== undefined ? { json: body } : {}) });
			const nothing = await api(`/api/projects/${missing}${suffix}`, { token: bob.token, method, ...(body !== undefined ? { json: body } : {}) });
			expect(theirs.status, `${method} ${suffix}`).toBe(404);
			// Same status and same body: Bob cannot even learn that the project exists.
			expect(await theirs.text(), `${method} ${suffix}`).toBe(await nothing.text());
		}
	});

	it("cannot read, list, replace or delete another account's assets", async () => {
		const direct = await api(`/api/projects/${project.id}/assets/${assetId}`, { token: bob.token });
		expect(direct.status).toBe(404);
		expect((await api(`/api/projects/${project.id}/assets/${assetId}`, { token: bob.token, method: "DELETE" })).status).toBe(404);
		expect((await upload(bob.token, project.id, "evil.png", "image/png", pngBytes())).status).toBe(404);
		expect((await upload(bob.token, project.id, "evil.wav", "audio/wav", pngBytes(), "audio")).status).toBe(404);

		// Bob's own project with Alice's asset id: the key is built from Bob's account, so it finds nothing.
		const own = ((await (await api("/api/projects", { token: bob.token })).json()) as any).projects[0].id;
		expect((await api(`/api/projects/${own}/assets/${assetId}`, { token: bob.token })).status).toBe(404);

		// Alice still has her asset, byte for byte.
		const mine = await api(`/api/projects/${project.id}/assets/${assetId}`, { token: alice.token });
		expect(mine.status).toBe(200);
		expect(new Uint8Array(await mine.arrayBuffer())).toEqual(pngBytes());
	});

	it("cannot join another account's live editing socket", async () => {
		const refused = await openSocket(`/api/projects/${project.id}/live`, bob.token);
		expect(refused.response.status).toBe(404);
		expect(refused.socket).toBeNull();

		// And Alice's socket never hears from Bob.
		const mine = await mustOpen(`/api/projects/${project.id}/live?client=alice-tab`, alice.token);
		expect((await mine.next((m) => m.type === "hello")).peers).toEqual([]);
		mine.close();
	});

	it("leaves the other account's data untouched after all of the above", async () => {
		expect(await getWorld(alice.token, project.id)).toEqual({ version: 2, world: { secret: "alice-only", entities: [1, 2, 3], more: "still secret" } });
		const detail = (await (await api(`/api/projects/${project.id}`, { token: alice.token })).json()) as any;
		expect(detail.project.name).toBe("Alice's secret world");
		const checkpoints = (await (await api(`/api/projects/${project.id}/checkpoints`, { token: alice.token })).json()) as any;
		expect(checkpoints.checkpoints.map((c: any) => c.label)).toEqual(["alice checkpoint"]);
		const assets = (await (await api(`/api/projects/${project.id}/assets`, { token: alice.token })).json()) as any;
		expect(assets.assets.map((a: any) => a.id)).toEqual([assetId]);
		const log = (await (await api(`/api/projects/${project.id}/chat`, { token: alice.token })).json()) as any;
		expect(log.messages.some((m: any) => m.content === "alice private prompt")).toBe(true);
	});

	it("keeps usage, quota and identity per account", async () => {
		const a = (await (await api("/api/me", { token: alice.token })).json()) as any;
		const b = (await (await api("/api/me", { token: bob.token })).json()) as any;
		expect(a.account.id).toBe(alice.account.id);
		expect(b.account.id).toBe(bob.account.id);
		expect(a.storage).toMatchObject({ assets: 1, projects: 1, bytes: 256 });
		expect(b.storage).toMatchObject({ assets: 0, projects: 1, bytes: 0 });
		expect(a.usage.tokens).toBeGreaterThan(0);
		expect(b.usage.tokens).toBe(0);
	});

	it("published content is public, but publishing rights are not", async () => {
		const published = await api(`/api/projects/${project.id}/publish`, { token: alice.token, json: { slug: unique("alice-game").toLowerCase() } });
		expect(published.status).toBe(200);
		slug = ((await published.json()) as any).slug;

		// Anyone may play; nobody else may unpublish, republish or take the slug.
		expect((await api(`/play/${slug}`)).status).toBe(200);
		expect((await api(`/api/projects/${project.id}/publish`, { token: bob.token, method: "DELETE" })).status).toBe(404);
		const own = ((await (await api("/api/projects", { token: bob.token })).json()) as any).projects[0].id;
		const steal = await api(`/api/projects/${own}/publish`, { token: bob.token, json: { slug } });
		expect(steal.status).toBe(409);
		expect((await (await api(`/play/${slug}`)).json() as any).world.secret).toBe("alice-only");
	});

	it("stores every object under the owner's prefix and every row under the owner's id", async () => {
		const objects = await env.BUCKET.list();
		const keys = objects.objects.map((object) => object.key);
		expect(keys.length).toBeGreaterThan(0);
		for (const key of keys) expect(key.startsWith(`accounts/${alice.account.id}/projects/${project.id}/`), key).toBe(true);
		expect(keys).toContain(`accounts/${alice.account.id}/projects/${project.id}/assets/${assetId}`);

		const rows = await env.DB.prepare("SELECT DISTINCT account_id FROM assets").all<{ account_id: string }>();
		expect(rows.results.map((row) => row.account_id)).toEqual([alice.account.id]);
	});

	it("a project object refuses calls made in another account's name (defence in depth)", async () => {
		// Reach Alice's object directly, bypassing the Worker, and claim to be Bob.
		const stub = exports.ProjectDO.getByName(`account:${alice.account.id}:project:${project.id}`);
		const asBob = { accountId: bob.account.id, projectId: project.id };
		await runInDurableObject(stub, (instance: ProjectDO) => {
			expect(() => instance.getWorld(asBob)).toThrow(/identity/);
			expect(() => instance.applyPatch(asBob, 2, "[]", { accountId: bob.account.id, name: "bob" })).toThrow(/identity/);
			expect(() => instance.listCheckpoints(asBob)).toThrow(/identity/);
			expect(() => instance.listChat(asBob, 10, null)).toThrow(/identity/);
			// The rightful owner is still served.
			expect(instance.getWorld({ accountId: alice.account.id, projectId: project.id }).version).toBe(2);
		});
		// The object Bob's id would map to is a different, empty one; it knows nothing of Alice's world.
		const bobsView = exports.ProjectDO.getByName(`account:${bob.account.id}:project:${project.id}`);
		expect((await bobsView.getWorld(asBob)).json).toBe("{}");
	});

	it("room participants never see account ids", async () => {
		const room = unique("shared-room");
		const a = await mustOpen(`/api/rooms/${room}/ws`, alice.token);
		await a.next((m) => m.type === "welcome");
		const b = await mustOpen(`/api/rooms/${room}/ws`, bob.token);
		const welcome = await b.next((m) => m.type === "welcome");
		const join = await a.next((m) => m.type === "join");
		expect(JSON.stringify([welcome, join])).not.toContain(alice.account.id);
		expect(JSON.stringify([welcome, join])).not.toContain(bob.account.id);
		a.close();
		b.close();
	});
});
