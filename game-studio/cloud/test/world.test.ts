import { evictDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { api, createProject, errorCode, getWorld, login, mustOpen, patch, unique, type Login } from "./helpers";

// A fresh account per test: the test configuration allows only 4 projects per account.
let user: Login;
beforeEach(async () => {
	user = await login();
});

const projectObject = (accountId: string, projectId: string) => exports.ProjectDO.getByName(`account:${accountId}:project:${projectId}`);

describe("world document", () => {
	it("starts at version 1 with the initial world, or an empty object", async () => {
		const withWorld = await createProject(user.token, unique("p"), { entities: [{ id: "cube" }], settings: { sky: "day" } });
		expect(withWorld.version).toBe(1);
		expect(await getWorld(user.token, withWorld.id)).toEqual({ version: 1, world: { entities: [{ id: "cube" }], settings: { sky: "day" } } });

		const empty = await createProject(user.token);
		expect(await getWorld(user.token, empty.id)).toEqual({ version: 1, world: {} });
	});

	it("applies a patch atomically and bumps the version", async () => {
		const project = await createProject(user.token, unique("p"), { entities: [] });
		const response = await patch(user.token, project.id, 1, [
			{ op: "add", path: "/entities/-", value: { id: "tree", pos: [1, 0, 2] } },
			{ op: "add", path: "/title", value: "Yard" },
		]);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ version: 2 });
		expect(response.headers.get("x-arcadia-version")).toBe("2");
		expect(await getWorld(user.token, project.id)).toEqual({ version: 2, world: { entities: [{ id: "tree", pos: [1, 0, 2] }], title: "Yard" } });
	});

	it("answers 409 with the current version when the base is stale, and changes nothing", async () => {
		const project = await createProject(user.token, unique("p"), { n: 0 });
		expect((await patch(user.token, project.id, 1, [{ op: "replace", path: "/n", value: 1 }])).status).toBe(200);

		const stale = await patch(user.token, project.id, 1, [{ op: "replace", path: "/n", value: 99 }]);
		expect(stale.status).toBe(409);
		expect(await stale.json()).toMatchObject({ error: { code: "version_conflict", version: 2 } });

		const future = await patch(user.token, project.id, 7, [{ op: "replace", path: "/n", value: 99 }]);
		expect(future.status).toBe(409);
		expect(await getWorld(user.token, project.id)).toEqual({ version: 2, world: { n: 1 } });
	});

	it("lets exactly one of several concurrent patches with the same base win", async () => {
		const project = await createProject(user.token, unique("p"), { winners: [] });
		const attempts = await Promise.all(
			Array.from({ length: 8 }, (_, i) => patch(user.token, project.id, 1, [{ op: "add", path: "/winners/-", value: i }])),
		);
		const statuses = attempts.map((response) => response.status).sort();
		expect(statuses).toEqual([200, 409, 409, 409, 409, 409, 409, 409]);
		const { version, world } = await getWorld(user.token, project.id);
		expect(version).toBe(2);
		expect(world.winners).toHaveLength(1);
	});

	it("rejects an invalid patch as a whole (422) and reports the failing operation", async () => {
		const project = await createProject(user.token, unique("p"), { a: 1 });
		const response = await patch(user.token, project.id, 1, [
			{ op: "replace", path: "/a", value: 2 },
			{ op: "test", path: "/a", value: 2 },
			{ op: "remove", path: "/does-not-exist" },
		]);
		expect(response.status).toBe(422);
		expect(await response.json()).toMatchObject({ error: { code: "patch_failed", index: 2, version: 1 } });
		expect(await getWorld(user.token, project.id)).toEqual({ version: 1, world: { a: 1 } });
	});

	it("validates the request envelope", async () => {
		const project = await createProject(user.token);
		expect((await api(`/api/projects/${project.id}/patch`, { token: user.token, json: { patch: [] } })).status).toBe(400);
		expect((await api(`/api/projects/${project.id}/patch`, { token: user.token, json: { base: 1, patch: {} } })).status).toBe(400);
		expect((await api(`/api/projects/${project.id}/patch`, { token: user.token, json: { base: 1.5, patch: [] } })).status).toBe(400);
		expect((await api(`/api/projects/${project.id}/patch`, { token: user.token, method: "POST", body: "{nope", headers: { "content-type": "application/json" } })).status).toBe(400);
		expect((await api(`/api/projects/${project.id}/patch`, { token: user.token, method: "POST", body: "base=1" })).status).toBe(415);
		expect((await api("/api/projects/not-a-uuid/world", { token: user.token })).status).toBe(400);
	});

	it("keeps an operation log", async () => {
		const project = await createProject(user.token, unique("p"), { n: 0 });
		for (let i = 1; i <= 3; i++) await patch(user.token, project.id, i, [{ op: "replace", path: "/n", value: i }], { "x-arcadia-client": "tab-1" });
		const all = (await (await api(`/api/projects/${project.id}/ops`, { token: user.token })).json()) as any;
		expect(all.version).toBe(4);
		expect(all.complete).toBe(true);
		expect(all.ops.map((op: any) => [op.version, op.base, op.kind])).toEqual([
			[1, 0, "init"],
			[2, 1, "patch"],
			[3, 2, "patch"],
			[4, 3, "patch"],
		]);
		expect(all.ops[3]).toMatchObject({ actor: user.account.name, client: "tab-1", patch: [{ op: "replace", path: "/n", value: 3 }] });

		const since = (await (await api(`/api/projects/${project.id}/ops?since=3`, { token: user.token })).json()) as any;
		expect(since.ops.map((op: any) => op.version)).toEqual([4]);
		expect((await api(`/api/projects/${project.id}/ops?since=abc`, { token: user.token })).status).toBe(400);
	});

	it("supports conditional reads of the world", async () => {
		const project = await createProject(user.token, unique("p"), { n: 0 });
		const first = await api(`/api/projects/${project.id}/world`, { token: user.token });
		expect(first.headers.get("etag")).toBe('"v1"');
		expect(first.headers.get("cache-control")).toBe("no-store");
		await first.text();
		const cached = await api(`/api/projects/${project.id}/world`, { token: user.token, headers: { "if-none-match": '"v1"' } });
		expect(cached.status).toBe(304);
	});

	it("survives eviction: reloads from the snapshot plus the operations after it", async () => {
		const project = await createProject(user.token, unique("p"), { log: [] });
		const stub = projectObject(user.account.id, project.id);

		// Fewer patches than the snapshot interval: the reload has to replay the op log.
		for (let i = 1; i <= 5; i++) expect((await patch(user.token, project.id, i, [{ op: "add", path: "/log/-", value: i }])).status).toBe(200);
		await evictDurableObject(stub);
		expect(await getWorld(user.token, project.id)).toEqual({ version: 6, world: { log: [1, 2, 3, 4, 5] } });

		// Past the snapshot interval (32): the reload starts from a newer snapshot.
		for (let i = 6; i <= 40; i++) expect((await patch(user.token, project.id, i, [{ op: "add", path: "/log/-", value: i }])).status).toBe(200);
		await evictDurableObject(stub);
		const { version, world } = await getWorld(user.token, project.id);
		expect(version).toBe(41);
		expect(world.log).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
		// And it still accepts the next patch on top.
		expect((await patch(user.token, project.id, 41, [{ op: "add", path: "/done", value: true }])).status).toBe(200);
	});

	it("enforces the world size limit, including growth through copy", async () => {
		const project = await createProject(user.token, unique("p"), { blobs: [] });
		const chunk = "x".repeat(20 * 1024);
		let version = 1;
		let refused: Response | null = null;
		for (let i = 0; i < 10; i++) {
			const response = await patch(user.token, project.id, version, [{ op: "add", path: "/blobs/-", value: chunk }]);
			if (response.status !== 200) {
				refused = response;
				break;
			}
			version += 1;
		}
		// 128 KiB limit, 20 KiB per patch: the 7th does not fit.
		expect(refused?.status).toBe(413);
		expect(await errorCode(refused!)).toBe("world_too_large");
		expect(version).toBe(7);

		const copy = await patch(user.token, project.id, version, [{ op: "copy", from: "/blobs", path: "/again" }]);
		expect(copy.status).toBe(413);
		expect((await getWorld(user.token, project.id)).version).toBe(version);

		// The request itself is capped too (32 KiB patch bodies in the test configuration).
		const huge = await patch(user.token, project.id, version, [{ op: "add", path: "/big", value: "y".repeat(40 * 1024) }]);
		expect(huge.status).toBe(413);
		expect(await errorCode(huge)).toBe("body_too_large");
	});

	it("refuses values nested deeper than the server can safely store", async () => {
		const nested = (depth: number) => {
			let value: unknown = "leaf";
			for (let i = 0; i < depth; i++) value = { child: value };
			return value;
		};
		const project = await createProject(user.token);
		const tooDeep = await patch(user.token, project.id, 1, [{ op: "add", path: "/tower", value: nested(200) }]);
		expect(tooDeep.status).toBe(400);
		expect(await errorCode(tooDeep)).toBe("patch_too_deep");
		expect((await patch(user.token, project.id, 1, [{ op: "add", path: "/tower", value: nested(100) }])).status).toBe(200);
		const created = await api("/api/projects", { token: user.token, json: { name: "deep", world: nested(200) } });
		expect(created.status).toBe(400);
		expect(await errorCode(created)).toBe("world_too_deep");
	});

	it("refuses an initial world over the limit", async () => {
		const response = await api("/api/projects", { token: user.token, json: { name: "too big", world: { blob: "z".repeat(130 * 1024) } } });
		expect(response.status).toBe(413);
	});
});

describe("checkpoints", () => {
	it("creates, lists and restores a checkpoint as a new version", async () => {
		const project = await createProject(user.token, unique("p"), { stage: "draft" });
		await patch(user.token, project.id, 1, [{ op: "replace", path: "/stage", value: "good" }]);

		const created = await api(`/api/projects/${project.id}/checkpoints`, { token: user.token, json: { label: "Before the boss fight" } });
		expect(created.status).toBe(201);
		const { checkpoint } = (await created.json()) as any;
		expect(checkpoint).toMatchObject({ label: "Before the boss fight", version: 2, createdBy: user.account.name });

		await patch(user.token, project.id, 2, [{ op: "replace", path: "/stage", value: "broken" }]);
		await patch(user.token, project.id, 3, [{ op: "add", path: "/junk", value: [1, 2, 3] }]);
		expect((await getWorld(user.token, project.id)).world).toEqual({ stage: "broken", junk: [1, 2, 3] });

		const list = (await (await api(`/api/projects/${project.id}/checkpoints`, { token: user.token })).json()) as any;
		expect(list.checkpoints).toHaveLength(1);
		expect(list.checkpoints[0].id).toBe(checkpoint.id);

		const restored = await api(`/api/projects/${project.id}/checkpoints/${checkpoint.id}/restore`, { token: user.token, json: { base: 4 } });
		expect(restored.status).toBe(200);
		expect(await restored.json()).toMatchObject({ version: 5, checkpoint: { id: checkpoint.id } });
		expect(await getWorld(user.token, project.id)).toEqual({ version: 5, world: { stage: "good" } });

		// History stays linear: the restore is an operation of its own, and editing continues on top of it.
		const ops = (await (await api(`/api/projects/${project.id}/ops?since=4`, { token: user.token })).json()) as any;
		expect(ops.ops).toHaveLength(1);
		expect(ops.ops[0]).toMatchObject({ version: 5, base: 4, kind: "restore", patch: { checkpoint: checkpoint.id } });
		expect((await patch(user.token, project.id, 5, [{ op: "add", path: "/after", value: true }])).status).toBe(200);

		// The restored state also survives a reload of the object.
		await evictDurableObject(projectObject(user.account.id, project.id));
		expect(await getWorld(user.token, project.id)).toEqual({ version: 6, world: { stage: "good", after: true } });
	});

	it("checks base, existence and the checkpoint limit", async () => {
		const project = await createProject(user.token, unique("p"), { n: 1 });
		const make = (label: string) => api(`/api/projects/${project.id}/checkpoints`, { token: user.token, json: { label } });
		const first = ((await (await make("one")).json()) as any).checkpoint;
		await patch(user.token, project.id, 1, [{ op: "replace", path: "/n", value: 2 }]);

		const stale = await api(`/api/projects/${project.id}/checkpoints/${first.id}/restore`, { token: user.token, json: { base: 1 } });
		expect(stale.status).toBe(409);
		expect(await stale.json()).toMatchObject({ error: { code: "version_conflict", version: 2 } });
		expect((await api(`/api/projects/${project.id}/checkpoints/9999/restore`, { token: user.token, method: "POST" })).status).toBe(404);
		expect((await api(`/api/projects/${project.id}/checkpoints/abc/restore`, { token: user.token, method: "POST" })).status).toBe(404);
		expect((await make("")).status).toBe(400);

		expect((await make("two")).status).toBe(201);
		expect((await make("three")).status).toBe(201);
		const over = await make("four");
		expect(over.status).toBe(409);
		expect(await errorCode(over)).toBe("checkpoint_limit");

		expect((await api(`/api/projects/${project.id}/checkpoints/${first.id}`, { token: user.token, method: "DELETE" })).status).toBe(204);
		expect((await api(`/api/projects/${project.id}/checkpoints/${first.id}`, { token: user.token, method: "DELETE" })).status).toBe(404);
		expect((await make("four")).status).toBe(201);

		// Without a base the restore applies to whatever is current.
		const second = ((await (await api(`/api/projects/${project.id}/checkpoints`, { token: user.token })).json()) as any).checkpoints.at(-1);
		const blind = await api(`/api/projects/${project.id}/checkpoints/${second.id}/restore`, { token: user.token, method: "POST" });
		expect(blind.status).toBe(200);
	});
});

describe("live socket", () => {
	it("broadcasts accepted patches, restores and presence to co-editors", async () => {
		const project = await createProject(user.token, unique("p"), { n: 0 });
		const path = `/api/projects/${project.id}/live`;
		const desk = await mustOpen(`${path}?client=desk`, user.token);
		const hello = await desk.next((m) => m.type === "hello");
		expect(hello).toMatchObject({ version: 1, you: { clientId: "desk", name: user.account.name }, peers: [] });

		const phone = await mustOpen(`${path}?client=phone`, user.token);
		expect((await phone.next((m) => m.type === "hello")).peers).toEqual([{ clientId: "desk", name: user.account.name }]);
		expect(await desk.next((m) => m.type === "presence")).toMatchObject({ event: "join", peer: { clientId: "phone" } });

		// A patch sent over HTTP reaches every socket, including the sender's own tab.
		const ops = [{ op: "replace", path: "/n", value: 1 }];
		expect((await patch(user.token, project.id, 1, ops, { "x-arcadia-client": "phone" })).status).toBe(200);
		for (const socket of [desk, phone]) {
			expect(await socket.next((m) => m.type === "patch")).toEqual({ type: "patch", version: 2, base: 1, actor: { name: user.account.name, clientId: "phone" }, patch: ops });
		}
		// A rejected patch is not broadcast.
		expect((await patch(user.token, project.id, 1, ops)).status).toBe(409);

		// Presence is relayed to the others, not echoed back.
		phone.send({ type: "presence", data: { cursor: [3, 4], selection: "tree" } });
		expect(await desk.next((m) => m.type === "presence" && m.event === "update")).toMatchObject({ peer: { clientId: "phone" }, data: { cursor: [3, 4], selection: "tree" } });

		// The runtime answers keep-alive pings without waking the object.
		desk.send("ping");
		expect(await desk.next((m) => m === "pong")).toBe("pong");

		const checkpoint = ((await (await api(`/api/projects/${project.id}/checkpoints`, { token: user.token, json: { label: "cp" } })).json()) as any).checkpoint;
		await api(`/api/projects/${project.id}/checkpoints/${checkpoint.id}/restore`, { token: user.token, method: "POST" });
		expect(await desk.next((m) => m.type === "restore")).toMatchObject({ version: 3, base: 2, checkpoint: { id: checkpoint.id, label: "cp" } });

		phone.close();
		expect(await desk.next((m) => m.type === "presence" && m.event === "leave")).toMatchObject({ peer: { clientId: "phone" } });
		expect(phone.messages.filter((m) => m.type === "presence" && m.event === "update")).toEqual([]);
		desk.close();
	});

	it("keeps sockets and their identity across hibernation", async () => {
		const project = await createProject(user.token, unique("p"), { n: 0 });
		const socket = await mustOpen(`/api/projects/${project.id}/live?client=sleepy`, user.token);
		await socket.next((m) => m.type === "hello");
		// Evict the object: memory is dropped, the hibernatable socket stays connected.
		await evictDurableObject(projectObject(user.account.id, project.id));
		expect((await patch(user.token, project.id, 1, [{ op: "replace", path: "/n", value: 5 }])).status).toBe(200);
		expect(await socket.next((m) => m.type === "patch")).toMatchObject({ version: 2 });
		const late = await mustOpen(`/api/projects/${project.id}/live?client=late`, user.token);
		expect((await late.next((m) => m.type === "hello")).peers).toEqual([{ clientId: "sleepy", name: user.account.name }]);
		socket.close();
		late.close();
	});

	it("limits connections per project and needs an upgrade request", async () => {
		const project = await createProject(user.token);
		const path = `/api/projects/${project.id}/live`;
		expect((await api(path, { token: user.token })).status).toBe(426);

		const sockets = [];
		for (let i = 0; i < 3; i++) sockets.push(await mustOpen(path, user.token));
		const extra = await mustOpen(path, user.token);
		expect(await extra.next((m) => m.type === "error")).toEqual({ type: "error", code: "too_many_connections" });
		expect((await extra.waitClosed()).code).toBe(4001);
		for (const socket of sockets) socket.close();
	});

	it("disconnects editors when the project is deleted", async () => {
		const project = await createProject(user.token);
		const socket = await mustOpen(`/api/projects/${project.id}/live`, user.token);
		await socket.next((m) => m.type === "hello");
		expect((await api(`/api/projects/${project.id}`, { token: user.token, method: "DELETE" })).status).toBe(204);
		expect((await socket.waitClosed()).code).toBe(4004);
		expect((await api(`/api/projects/${project.id}/world`, { token: user.token })).status).toBe(404);
	});
});

describe("project index", () => {
	it("lists, reads, renames and deletes projects, and enforces the project quota", async () => {
		const owner = await login();
		const a = await createProject(owner.token, "First world");
		const b = await createProject(owner.token, "Second world");
		const list = (await (await api("/api/projects", { token: owner.token })).json()) as any;
		expect(list.projects.map((p: any) => p.id).sort()).toEqual([a.id, b.id].sort());

		const renamed = await api(`/api/projects/${a.id}`, { token: owner.token, method: "PATCH", json: { name: "Renamed", description: "A yard" } });
		expect(renamed.status).toBe(200);
		await patch(owner.token, a.id, 1, [{ op: "add", path: "/x", value: 1 }]);
		const detail = (await (await api(`/api/projects/${a.id}`, { token: owner.token })).json()) as any;
		expect(detail.project).toMatchObject({ id: a.id, name: "Renamed", description: "A yard", version: 2, published: null, checkpoints: 0 });

		// Test configuration allows 4 projects per account.
		await createProject(owner.token);
		await createProject(owner.token);
		const over = await api("/api/projects", { token: owner.token, json: { name: "one too many" } });
		expect(over.status).toBe(409);
		expect(await errorCode(over)).toBe("project_limit");

		expect((await api(`/api/projects/${b.id}`, { token: owner.token, method: "DELETE" })).status).toBe(204);
		expect((await api(`/api/projects/${b.id}`, { token: owner.token })).status).toBe(404);
		expect((await api("/api/projects", { token: owner.token, json: { name: "fits again" } })).status).toBe(201);
		expect((await api("/api/projects", { token: owner.token, json: { name: "" } })).status).toBe(400);
	});
});
