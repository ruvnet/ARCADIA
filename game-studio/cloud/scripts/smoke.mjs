#!/usr/bin/env node
/**
 * Smoke test: drives a RUNNING local dev server with the browser SDK over real HTTP
 * and real WebSockets (the test-suite injects both; this does not).
 *
 *   npm run dev      in one terminal (starts the mock upstreams and the API)
 *   npm run smoke    in another
 *
 * Usage: node scripts/smoke.mjs [baseUrl]      default http://127.0.0.1:8787
 * Exits 0 when every step passed.
 */

import { ArcadiaCloud } from "../client/arcadia-cloud.js";

const baseUrl = process.argv[2] ?? process.env.ARCADIA_URL ?? "http://127.0.0.1:8787";
const tag = Math.random().toString(36).slice(2, 8);
const results = [];

async function step(name, run) {
	try {
		const detail = await run();
		results.push({ name, ok: true });
		console.log(`PASS  ${name}${detail ? `  (${detail})` : ""}`);
	} catch (error) {
		results.push({ name, ok: false });
		console.log(`FAIL  ${name}: ${error?.code ? `${error.code} ` : ""}${error?.message ?? error}`);
	}
}

function assert(condition, message) {
	if (!condition) throw new Error(message);
}

/** Resolves once `check()` returns something truthy, or rejects after `ms`. */
async function until(check, what, ms = 5000) {
	const deadline = Date.now() + ms;
	for (;;) {
		const value = await check();
		if (value) return value;
		if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
		await new Promise((resolve) => setTimeout(resolve, 25));
	}
}

const png = (size) => {
	const bytes = new Uint8Array(size);
	bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	return bytes;
};

const cloud = new ArcadiaCloud({ baseUrl, clientId: "smoke-desk" });
let project;
let asset;
let slug;

await step("health", async () => {
	const health = await cloud.health();
	assert(health.ok === true, "not ok");
	return `runtime ${health.runtime}, auth ${JSON.stringify(health.auth)}`;
});

await step("dev login + me", async () => {
	const login = await cloud.devLogin(`smoke-${tag}`);
	const me = await cloud.me();
	assert(me.account.id === login.account.id, "account mismatch");
	return `account ${me.account.name}`;
});

await step("create project, read world", async () => {
	project = await cloud.createProject({ name: `Smoke ${tag}`, world: { entities: [], counter: 0 } });
	const { version, world } = await cloud.getWorld(project.id);
	assert(version === 1 && Array.isArray(world.entities), "unexpected world");
});

await step("patch, then 409 on a stale base", async () => {
	const { version } = await cloud.patch(project.id, 1, [{ op: "add", path: "/entities/-", value: { id: "tree" } }]);
	assert(version === 2, `version ${version}`);
	const conflict = await cloud.patch(project.id, 1, [{ op: "add", path: "/entities/-", value: { id: "late" } }]).catch((error) => error);
	assert(conflict.status === 409 && conflict.details.version === 2, "expected a 409 with version 2");
	return "409 carried version 2";
});

await step("patch with retry (5 concurrent increments)", async () => {
	const editors = Array.from({ length: 5 }, (_, i) => new ArcadiaCloud({ baseUrl, token: cloud.token, clientId: `smoke-${i}` }));
	const done = await Promise.all(
		editors.map((editor) => editor.patchWithRetry(project.id, (world) => [{ op: "replace", path: "/counter", value: world.counter + 1 }], { maxAttempts: 20 })),
	);
	const { world } = await cloud.getWorld(project.id);
	assert(world.counter === 5, `counter is ${world.counter}`);
	return `attempts ${done.map((result) => result.attempts).join(",")}`;
});

await step("live socket (real WebSocket, token as subprotocol)", async () => {
	const seen = [];
	const live = cloud.live(project.id, { onHello: (m) => seen.push(["hello", m.version]), onPatch: (m) => seen.push(["patch", m.version, m.actor.clientId]) });
	await live.ready;
	await until(() => seen.some((event) => event[0] === "hello"), "hello");
	const phone = new ArcadiaCloud({ baseUrl, token: cloud.token, clientId: "smoke-phone" });
	const before = (await cloud.getWorld(project.id)).version;
	await phone.patch(project.id, before, [{ op: "add", path: "/fromPhone", value: true }]);
	await until(() => seen.some((event) => event[0] === "patch" && event[2] === "smoke-phone"), "patch broadcast");
	live.close();
	return `hello at v${seen[0][1]}, patch v${before + 1} from smoke-phone`;
});

await step("checkpoint and restore", async () => {
	const checkpoint = await cloud.createCheckpoint(project.id, "smoke checkpoint");
	const { version } = await cloud.getWorld(project.id);
	await cloud.patch(project.id, version, [{ op: "replace", path: "/counter", value: 999 }]);
	const restored = await cloud.restoreCheckpoint(project.id, checkpoint.id);
	const { world } = await cloud.getWorld(project.id);
	assert(world.counter === 5, `counter after restore is ${world.counter}`);
	return `restored as v${restored.version}`;
});

await step("asset upload, list, range read, type limit", async () => {
	asset = await cloud.uploadAsset(project.id, png(2048), { name: "smoke.png", contentType: "image/png" });
	const listed = await cloud.listAssets(project.id);
	assert(listed.length === 1 && listed[0].size === 2048, "listing mismatch");
	const part = await cloud.fetchAsset(project.id, asset.id, { range: "bytes=0-7" });
	assert(part.status === 206 && (await part.arrayBuffer()).byteLength === 8, "range read failed");
	const refused = await cloud.uploadAsset(project.id, png(64), { name: "x.html", contentType: "text/html" }).catch((error) => error);
	assert(refused.status === 415, `expected 415, got ${refused.status}`);
	return "206 for bytes=0-7, 415 for text/html";
});

await step("chat through the mock upstream (JSON and stream)", async () => {
	const answer = await cloud.chat(project.id, { max_tokens: 32, messages: [{ role: "user", content: "hello [[mock:in=11]] [[mock:out=7]]" }] });
	assert(answer.content[0].text.startsWith("Mock reply to: hello"), "unexpected answer");
	let pieces = 0;
	const stream = await cloud.chatStream(project.id, { max_tokens: 32, messages: [{ role: "user", content: "stream please" }] }, { onText: () => pieces++ });
	assert(stream.text === "Mock reply to: stream please" && pieces > 1, "stream mismatch");
	const used = await until(async () => {
		const { usage } = await cloud.me();
		return usage.chatRequests === 2 && usage.tokens > 0 && usage.tokens < 200 ? usage.tokens : null;
	}, "usage to settle");
	return `${pieces} stream chunks, ${used} tokens booked today`;
});

await step("publish, public play, unpublish", async () => {
	slug = `smoke-${tag}`;
	await cloud.publish(project.id, { slug });
	const player = new ArcadiaCloud({ baseUrl });
	const game = await player.play(slug);
	assert(game.world.counter === 5 && game.runtime.version, "published world mismatch");
	const publicAsset = await fetch(player.playAssetUrl(slug, asset.id));
	assert(publicAsset.status === 200 && publicAsset.headers.get("access-control-allow-origin") === "*", "public asset failed");
	await publicAsset.arrayBuffer();
	await cloud.unpublish(project.id);
	const gone = await player.play(slug).catch((error) => error);
	assert(gone.status === 404, "still published");
	return `/play/${slug} served v${game.version}, then 404`;
});

await step("pulse search through the mock (MISS then HIT)", async () => {
	const term = `smoke ${tag}`;
	const first = await cloud.request("/api/pulse/search", { query: { q: term } });
	const firstCache = first.headers.get("x-arcadia-cache");
	const data = (await first.json()).data;
	assert(firstCache === "MISS" && Array.isArray(data.songs) && Array.isArray(data.warnings), "first search");
	const cache = await until(async () => {
		const again = await cloud.request("/api/pulse/search", { query: { q: term } });
		await again.text();
		return again.headers.get("x-arcadia-cache") === "HIT" ? "HIT" : null;
	}, "cache hit");
	const plan = await cloud.pulsePlan({ mode: "local", prompt: "menu music" });
	assert(typeof plan.data.url === "string" && plan.data.credits === 0, "plan");
	return `${firstCache} then ${cache}`;
});

await step("room: two players, relay, leave", async () => {
	const other = new ArcadiaCloud({ baseUrl });
	await other.devLogin(`smoke-guest-${tag}`);
	const room = `smoke-${tag}`;
	const seen = [];
	const a = cloud.room(room, { maxPlayers: 2, onJoin: (p) => seen.push(["join", p.name]), onState: (_from, data) => seen.push(["state", data.x]), onLeave: () => seen.push(["leave"]) });
	await a.ready;
	const b = other.room(room, {});
	await b.ready;
	await until(() => seen.some((event) => event[0] === "join"), "join");
	b.sendState({ x: 42 });
	await until(() => seen.some((event) => event[0] === "state" && event[1] === 42), "state relay");
	b.close();
	await until(() => seen.some((event) => event[0] === "leave"), "leave");
	a.close();
	return seen.map((event) => event[0]).join(" > ");
});

await step("tenant isolation over HTTP", async () => {
	const stranger = new ArcadiaCloud({ baseUrl });
	await stranger.devLogin(`smoke-stranger-${tag}`);
	const world = await stranger.getWorld(project.id).catch((error) => error);
	const patch = await stranger.patch(project.id, 1, []).catch((error) => error);
	const read = await stranger.fetchAsset(project.id, asset.id).catch((error) => error);
	assert(world.status === 404 && patch.status === 404 && read.status === 404, `got ${world.status}/${patch.status}/${read.status}`);
	assert((await stranger.listProjects()).length === 0, "stranger sees projects");
	return "404 / 404 / 404";
});

await step("delete project", async () => {
	await cloud.deleteProject(project.id);
	const gone = await cloud.getWorld(project.id).catch((error) => error);
	assert(gone.status === 404, "project still there");
});

const failed = results.filter((result) => !result.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed (${baseUrl})`);
process.exit(failed === 0 ? 0 : 1);
