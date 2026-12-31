/**
 * The browser SDK (client/arcadia-cloud.js) run against the real Worker. `fetch` and
 * the socket factory are injected so that requests go straight into the Worker
 * instead of over the network; everything else is the code a browser would run.
 */

import { exports } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";
import { ArcadiaCloud, ArcadiaError } from "../client/arcadia-cloud.js";
import { accountObject, pngBytes, unique, wavBytes } from "./helpers";

function client(clientId?: string, token?: string) {
	return new ArcadiaCloud({
		baseUrl: "http://localhost",
		...(clientId ? { clientId } : {}),
		...(token ? { token } : {}),
		fetch: (input: RequestInfo | URL, init?: RequestInit) => exports.default.fetch(new Request(input, init)),
		socketFactory: async (url: string, protocols: string[]) => {
			const response = await exports.default.fetch(
				new Request(url.replace(/^ws/, "http"), { headers: { upgrade: "websocket", "sec-websocket-protocol": protocols.join(", ") } }),
			);
			if (!response.webSocket) throw new Error(`upgrade refused: ${response.status}`);
			response.webSocket.accept();
			return response.webSocket;
		},
	});
}

async function signedIn(clientId?: string) {
	const cloud = client(clientId);
	const { account } = await cloud.devLogin(unique("sdk"));
	return { cloud, account };
}

describe("client SDK: basics", () => {
	it("signs in and manages projects", async () => {
		const cloud = client();
		await expect(cloud.me()).rejects.toMatchObject({ code: "not_signed_in" });
		expect(await cloud.health()).toMatchObject({ ok: true, auth: ["dev"] });

		const login = await cloud.devLogin(unique("sdk"));
		expect(cloud.token).toBe(login.token);
		expect((await cloud.me()).account.id).toBe(login.account.id);

		const project = await cloud.createProject({ name: "From the SDK", world: { entities: [] } });
		expect((await cloud.listProjects()).map((p: any) => p.id)).toEqual([project.id]);
		expect((await cloud.updateProject(project.id, { description: "hello" })).description).toBe("hello");
		expect(await cloud.getWorld(project.id)).toEqual({ version: 1, world: { entities: [] } });
		expect((await cloud.getProject(project.id)).version).toBe(1);
		await cloud.deleteProject(project.id);
		await expect(cloud.getProject(project.id)).rejects.toMatchObject({ status: 404, code: "project_not_found" });
	});

	it("turns error answers into ArcadiaError with code, details and retry time", async () => {
		const { cloud, account } = await signedIn();
		const project = await cloud.createProject({ name: "errors", world: { n: 0 } });
		await cloud.patch(project.id, 1, [{ op: "replace", path: "/n", value: 1 }]);

		const conflict = await cloud.patch(project.id, 1, [{ op: "replace", path: "/n", value: 2 }]).catch((error: unknown) => error);
		expect(conflict).toBeInstanceOf(ArcadiaError);
		expect(conflict).toMatchObject({ status: 409, code: "version_conflict", details: { version: 2 } });

		const invalid = await cloud.patch(project.id, 2, [{ op: "remove", path: "/missing" }]).catch((error: unknown) => error);
		expect(invalid).toMatchObject({ status: 422, code: "patch_failed", details: { index: 0, version: 2 } });

		await accountObject(account.id).setLimits({ ratePerMinute: 0, rateBurst: 0 });
		const limited = await cloud.listProjects().catch((error: unknown) => error);
		expect(limited).toMatchObject({ status: 429, code: "rate_limited" });
		expect((limited as ArcadiaError).retryAfter).toBeGreaterThan(0);
	});
});

describe("client SDK: patch with retry", () => {
	it("rebases on the latest world after a conflict", async () => {
		const { cloud } = await signedIn("tab-a");
		const other = client("tab-b", cloud.token!);
		const project = await cloud.createProject({ name: "retry", world: { entities: ["rock"] } });

		// Tab B holds version 1. Tab A changes the world behind its back.
		const stale = await other.getWorld(project.id);
		await cloud.patch(project.id, 1, [{ op: "add", path: "/entities/-", value: "tree" }]);

		const seen: [number, string[]][] = [];
		const result = await other.patchWithRetry(
			project.id,
			(world: any, version: number) => {
				seen.push([version, [...world.entities]]);
				return [{ op: "add", path: "/entities/-", value: `bush after ${world.entities.length} things` }];
			},
			stale,
		);
		expect(result).toEqual({ applied: true, version: 3, attempts: 2 });
		// First attempt was built on the stale world, the second on the fresh one.
		expect(seen).toEqual([
			[1, ["rock"]],
			[2, ["rock", "tree"]],
		]);
		expect((await cloud.getWorld(project.id)).world.entities).toEqual(["rock", "tree", "bush after 2 things"]);
	});

	it("loses no update when several editors increment the same value at once", async () => {
		const { cloud } = await signedIn();
		const project = await cloud.createProject({ name: "counter", world: { counter: 0 } });
		const editors = Array.from({ length: 5 }, (_, i) => client(`editor-${i}`, cloud.token!));
		const results = await Promise.all(
			editors.map((editor) =>
				editor.patchWithRetry(project.id, (world: any) => [{ op: "replace", path: "/counter", value: world.counter + 1 }], { maxAttempts: 20 }),
			),
		);
		expect(results.every((result) => result.applied)).toBe(true);
		expect(results.some((result) => result.attempts > 1)).toBe(true);
		expect(await cloud.getWorld(project.id)).toEqual({ version: 6, world: { counter: 5 } });
	});

	it("stops when there is nothing to do, and gives up after maxAttempts", async () => {
		const { cloud } = await signedIn();
		const project = await cloud.createProject({ name: "giving up", world: { done: true, n: 0 } });
		expect(await cloud.patchWithRetry(project.id, (world: any) => (world.done ? null : [{ op: "add", path: "/x", value: 1 }]))).toEqual({
			applied: false,
			version: 1,
			attempts: 1,
		});

		// A rival that always gets in first: every attempt conflicts.
		const rival = client("rival", cloud.token!);
		let attempts = 0;
		const failure = await cloud
			.patchWithRetry(
				project.id,
				async (_world: any, version: number) => {
					attempts += 1;
					await rival.patch(project.id, version, [{ op: "replace", path: "/n", value: attempts }]);
					return [{ op: "replace", path: "/n", value: -1 }];
				},
				{ maxAttempts: 3 },
			)
			.catch((error: unknown) => error);
		expect(failure).toMatchObject({ code: "version_conflict" });
		expect(attempts).toBe(3);
		expect((await cloud.getWorld(project.id)).world.n).toBe(3);
		// Other errors are not retried.
		await expect(cloud.patchWithRetry(project.id, () => [{ op: "remove", path: "/nope" }])).rejects.toMatchObject({ code: "patch_failed" });
	});
});

describe("client SDK: live socket and rooms", () => {
	it("follows a project live: hello, patches from other tabs, presence, restore", async () => {
		const { cloud } = await signedIn("desk");
		const phone = client("phone", cloud.token!);
		const project = await cloud.createProject({ name: "live", world: { n: 0 } });

		const events: any[] = [];
		const statuses: string[] = [];
		const live = cloud.live(project.id, {
			onHello: (m: any) => events.push(["hello", m.version, m.peers.length]),
			onPatch: (m: any) => events.push(["patch", m.version, m.actor.clientId, m.patch]),
			onPresence: (m: any) => events.push(["presence", m.event, m.peer.clientId, m.data ?? null]),
			onRestore: (m: any) => events.push(["restore", m.version, m.checkpoint.label]),
			onGap: (gap: any) => events.push(["gap", gap]),
			onStatus: (status: string) => statuses.push(status),
			pingMs: 0,
		});
		await live.ready;
		await vi.waitFor(() => expect(events).toContainEqual(["hello", 1, 0]));
		expect(live.status).toBe("open");

		const other = phone.live(project.id, { pingMs: 0 });
		await other.ready;
		await vi.waitFor(() => expect(events).toContainEqual(["presence", "join", "phone", null]));
		expect(other.sendPresence({ cursor: [1, 2] })).toBe(true);
		await vi.waitFor(() => expect(events).toContainEqual(["presence", "update", "phone", { cursor: [1, 2] }]));

		await phone.patch(project.id, 1, [{ op: "replace", path: "/n", value: 1 }]);
		await cloud.patch(project.id, 2, [{ op: "replace", path: "/n", value: 2 }]);
		await vi.waitFor(() => expect(live.version).toBe(3));
		expect(events).toContainEqual(["patch", 2, "phone", [{ op: "replace", path: "/n", value: 1 }]]);
		expect(events).toContainEqual(["patch", 3, "desk", [{ op: "replace", path: "/n", value: 2 }]]);

		const checkpoint = await cloud.createCheckpoint(project.id, "sdk checkpoint");
		await cloud.restoreCheckpoint(project.id, checkpoint.id, { base: 3 });
		await vi.waitFor(() => expect(events).toContainEqual(["restore", 4, "sdk checkpoint"]));
		expect(live.version).toBe(4);
		expect((await cloud.listCheckpoints(project.id)).map((c: any) => c.label)).toEqual(["sdk checkpoint"]);
		expect((await cloud.listOps(project.id, { since: 3 })).ops.map((op: any) => op.kind)).toEqual(["restore"]);

		other.close();
		await vi.waitFor(() => expect(events).toContainEqual(["presence", "leave", "phone", null]));
		// Nothing was missed, so no gap was ever reported.
		expect(events.filter((event) => event[0] === "gap")).toEqual([]);
		live.close();
		expect(live.status).toBe("closed");
		expect(statuses).toEqual(["open", "closed"]);
	});

	it("reports a gap when the client is behind, and a refused connection", async () => {
		const { cloud } = await signedIn();
		const project = await cloud.createProject({ name: "gap", world: { n: 0 } });
		await cloud.patch(project.id, 1, [{ op: "replace", path: "/n", value: 1 }]);
		await cloud.patch(project.id, 2, [{ op: "replace", path: "/n", value: 2 }]);

		const gaps: any[] = [];
		const live = cloud.live(project.id, { version: 1, onGap: (gap: any) => gaps.push(gap), pingMs: 0 });
		await live.ready;
		await vi.waitFor(() => expect(gaps).toEqual([{ have: 1, current: 3 }]));
		// Catching up is one call.
		expect((await cloud.listOps(project.id, { since: 1 })).ops.map((op: any) => op.version)).toEqual([2, 3]);
		live.close();

		const refused = cloud.live(crypto.randomUUID(), { pingMs: 0 });
		await expect(refused.ready).rejects.toThrow(/refused: 404/);
		expect(refused.status).toBe("closed");
	});

	it("plays in a room: welcome, join, state relay, events, leave", async () => {
		const { cloud: ann } = await signedIn();
		const { cloud: ben } = await signedIn();
		const room = unique("sdk-room");
		const seenByAnn: any[] = [];
		const seenByBen: any[] = [];

		const a = ann.room(room, {
			maxPlayers: 2,
			pingMs: 0,
			onWelcome: (m: any) => seenByAnn.push(["welcome", m.players.length, m.config.maxPlayers]),
			onJoin: (p: any) => seenByAnn.push(["join", p.name]),
			onLeave: (p: any) => seenByAnn.push(["leave", p.name]),
			onState: (_from: string, data: any) => seenByAnn.push(["state", data]),
			onEvent: (_from: string, data: any) => seenByAnn.push(["event", data]),
		});
		await a.ready;
		const b = ben.room(room, { pingMs: 0, onWelcome: (m: any) => seenByBen.push(["welcome", m.players.length]), onState: (_from: string, data: any) => seenByBen.push(["state", data]) });
		await b.ready;
		await vi.waitFor(() => expect(seenByBen).toContainEqual(["welcome", 1]));
		expect(await ann.roomInfo(room)).toMatchObject({ exists: true, players: 2, maxPlayers: 2 });

		a.sendState({ x: 10 });
		b.sendState({ x: 20 });
		b.sendEvent({ emote: "wave" });
		await vi.waitFor(() => {
			expect(seenByBen).toContainEqual(["state", { x: 10 }]);
			expect(seenByAnn).toContainEqual(["state", { x: 20 }]);
			expect(seenByAnn).toContainEqual(["event", { emote: "wave" }]);
		});

		b.close();
		await vi.waitFor(() => expect(seenByAnn.map((event) => event[0])).toEqual(["welcome", "join", "state", "event", "leave"]));
		expect(seenByAnn[0]).toEqual(["welcome", 0, 2]);
		a.close();
	});
});

describe("client SDK: assets, chat, publishing, pulse", () => {
	it("covers the remaining endpoints end to end", async () => {
		const { cloud } = await signedIn();
		const project = await cloud.createProject({ name: "Everything", world: { level: 1 } });

		// Assets and audio
		const asset = await cloud.uploadAsset(project.id, pngBytes(500), { name: "tile.png", contentType: "image/png" });
		const audio = await cloud.importAudio(project.id, wavBytes(800), { name: "theme.wav", contentType: "audio/wav", title: "Theme", credits: "Made in Pulse Studio" });
		expect(audio.meta).toEqual({ source: "pulse", title: "Theme", credits: "Made in Pulse Studio" });
		expect((await cloud.listAssets(project.id)).map((a: any) => a.name).sort()).toEqual(["theme.wav", "tile.png"]);
		expect((await cloud.listAssets(project.id, { kind: "audio" })).map((a: any) => a.id)).toEqual([audio.id]);
		const fetched = await cloud.fetchAsset(project.id, asset.id);
		expect(new Uint8Array(await fetched.arrayBuffer())).toEqual(pngBytes(500));
		const partial = await cloud.fetchAsset(project.id, asset.id, { range: "bytes=0-7" });
		expect(partial.status).toBe(206);
		await partial.arrayBuffer();
		await expect(cloud.uploadAsset(project.id, pngBytes(10), { name: "x.html", contentType: "text/html" })).rejects.toMatchObject({ code: "type_not_allowed" });
		expect(cloud.catalogUrl("packs/a b/crate.glb")).toBe("http://localhost/catalog/packs/a%20b/crate.glb");
		expect((await cloud.listCatalog({ prefix: "nothing/" })).objects).toEqual([]);

		// Chat, whole and streamed
		const answer = await cloud.chat(project.id, { max_tokens: 50, messages: [{ role: "user", content: "Name this level" }] });
		expect(answer.content[0].text).toBe("Mock reply to: Name this level");
		const pieces: string[] = [];
		const eventNames: string[] = [];
		const streamed = await cloud.chatStream(
			project.id,
			{ max_tokens: 50, messages: [{ role: "user", content: "Describe the sky [[mock:in=9]] [[mock:out=5]]" }] },
			{ onText: (text: string) => pieces.push(text), onEvent: (event: any) => eventNames.push(event.event) },
		);
		expect(streamed).toEqual({ text: "Mock reply to: Describe the sky", stopReason: "end_turn", usage: { input_tokens: 9, output_tokens: 5 } });
		expect(pieces.length).toBeGreaterThan(1);
		expect(pieces.join("")).toBe(streamed.text);
		expect(eventNames[0]).toBe("message_start");
		expect(eventNames.at(-1)).toBe("message_stop");
		await vi.waitFor(async () => expect(await cloud.chatLog(project.id)).toHaveLength(4));

		// Publishing
		const slug = unique("sdk-game").toLowerCase();
		expect(await cloud.publishStatus(project.id)).toBeNull();
		expect(await cloud.publish(project.id, { slug })).toMatchObject({ slug, version: 1 });
		// A player needs no session and sends no custom headers.
		const player = client();
		expect(await player.play(slug)).toMatchObject({ slug, version: 1, world: { level: 1 } });
		expect(player.playAssetUrl(slug, asset.id)).toBe(`http://localhost/play/${slug}/assets/${asset.id}`);
		const publicAsset = await exports.default.fetch(new Request(player.playAssetUrl(slug, asset.id)));
		expect(publicAsset.status).toBe(200);
		await publicAsset.arrayBuffer();
		await cloud.unpublish(project.id);
		await expect(player.play(slug)).rejects.toMatchObject({ status: 404, code: "not_published" });

		// Pulse
		const term = unique("sdk-search");
		const found = (await cloud.pulseSearch(term, { limit: 1 })).data as any;
		expect(found.warnings).toEqual([]);
		expect(found.songs).toHaveLength(1);
		expect(found.songs[0]).toMatchObject({ id: "pulse:mock-1", provider: "pulse", title: `Mock song 1 for "${term}"` });
		const plan = (await cloud.pulsePlan({ mode: "local", prompt: "calm menu music" })).data as any;
		expect(plan).toMatchObject({ status: "Review in Pulse. Nothing generated or charged.", credits: 0 });
		expect(plan.url.startsWith("https://pulse.ruv.io/pro.html?studio=1&copilot=1#pulse=")).toBe(true);
		// Pulse itself refuses a style with "local" (that belongs to its Song Lab): what it says reaches the caller.
		await expect(cloud.pulsePlan({ mode: "local", prompt: "calm menu music", style: "acoustic" })).rejects.toMatchObject({ status: 502, code: "pulse_tool_error", message: "Choose Song Lab for local arrangement options." });

		await cloud.deleteAsset(project.id, audio.id);
		expect((await cloud.listAssets(project.id)).map((a: any) => a.id)).toEqual([asset.id]);
	});
});
