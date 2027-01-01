import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { api, createProject, errorCode, login, pngBytes, unique, upload, wavBytes, type Login } from "./helpers";

let user: Login;
let project: { id: string };
beforeEach(async () => {
	user = await login();
	project = await createProject(user.token);
});

/** Objects stored for the current test's project (the bucket is shared by the whole file). */
const stored = async () => (await env.BUCKET.list({ prefix: `accounts/${user.account.id}/projects/${project.id}/` })).objects;

const glb = (size = 64) => {
	const bytes = new Uint8Array(size);
	bytes.set(new TextEncoder().encode("glTF"));
	return bytes;
};

describe("asset upload", () => {
	it("stores a file under the account prefix and lists it", async () => {
		const bytes = pngBytes(1000);
		const response = await upload(user.token, project.id, "My Texture (1).png", "image/png", bytes);
		expect(response.status).toBe(201);
		const { asset } = (await response.json()) as any;
		expect(asset).toMatchObject({ kind: "asset", name: "My Texture (1).png", contentType: "image/png", size: 1000 });
		expect(asset.url).toBe(`/api/projects/${project.id}/assets/${asset.id}`);

		const object = await env.BUCKET.head(`accounts/${user.account.id}/projects/${project.id}/assets/${asset.id}`);
		expect(object?.size).toBe(1000);
		expect(object?.httpMetadata?.contentType).toBe("image/png");

		const list = (await (await api(`/api/projects/${project.id}/assets`, { token: user.token })).json()) as any;
		expect(list.assets).toHaveLength(1);
		expect(list.assets[0]).toMatchObject({ id: asset.id, size: 1000 });
	});

	it("enforces the size limit before storing anything", async () => {
		// Test configuration: 64 KiB per file.
		const response = await upload(user.token, project.id, "big.png", "image/png", pngBytes(64 * 1024 + 1));
		expect(response.status).toBe(413);
		expect(await response.json()).toMatchObject({ error: { code: "asset_too_large", maxBytes: 64 * 1024 } });
		expect((await upload(user.token, project.id, "exact.png", "image/png", pngBytes(64 * 1024))).status).toBe(201);
		expect((await upload(user.token, project.id, "empty.png", "image/png", new Uint8Array(0))).status).toBeGreaterThanOrEqual(400);
		expect(await stored()).toHaveLength(1);
	});

	it("requires a declared length", async () => {
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(pngBytes(100));
				controller.close();
			},
		});
		const response = await api(`/api/projects/${project.id}/assets?name=a.png`, { token: user.token, method: "POST", body: stream, headers: { "content-type": "image/png" } });
		expect(response.status).toBe(411);
	});

	it("enforces the content-type allow-list and checks the bytes against the declared type", async () => {
		const html = new TextEncoder().encode("<!doctype html><script>alert(1)</script>");
		const cases: [string, string, Uint8Array, number, string][] = [
			["page.html", "text/html", html, 415, "type_not_allowed"],
			["image.svg", "image/svg+xml", html, 415, "type_not_allowed"],
			["script.js", "application/javascript", html, 415, "type_not_allowed"],
			["fake.png", "image/png", html, 415, "content_mismatch"],
			["fake.glb", "model/gltf-binary", pngBytes(), 415, "content_mismatch"],
			["fake.json", "application/json", pngBytes(), 415, "content_mismatch"],
			["tool.exe", "application/octet-stream", glb(), 415, "extension_not_allowed"],
		];
		for (const [name, type, bytes, status, code] of cases) {
			const response = await upload(user.token, project.id, name, type, bytes);
			expect(response.status, name).toBe(status);
			expect(await errorCode(response), name).toBe(code);
		}
		expect((await api(`/api/projects/${project.id}/assets`, { token: user.token, method: "POST", body: pngBytes(), headers: { "content-type": "image/png" } })).status).toBe(400);
		expect(await stored()).toHaveLength(0);
		expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM assets WHERE project_id = ?1").bind(project.id).first<{ n: number }>())?.n).toBe(0);

		const accepted: [string, string, Uint8Array][] = [
			["scene.glb", "model/gltf-binary", glb()],
			["scene.gltf", "model/gltf+json", new TextEncoder().encode('{"asset":{"version":"2.0"}}')],
			["data.json", "application/json; charset=utf-8", new TextEncoder().encode("  [1,2,3]")],
			["buffer.bin", "application/octet-stream", new Uint8Array([1, 2, 3, 4])],
			["photo.jpg", "image/jpg", new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])],
		];
		for (const [name, type, bytes] of accepted) expect((await upload(user.token, project.id, name, type, bytes)).status, name).toBe(201);
	});

	it("enforces the account storage quota and the per-project asset count", async () => {
		// Test configuration: 160 KiB per account, 6 assets per project, 64 KiB per file.
		expect((await upload(user.token, project.id, "a.png", "image/png", pngBytes(60 * 1024))).status).toBe(201);
		expect((await upload(user.token, project.id, "b.png", "image/png", pngBytes(60 * 1024))).status).toBe(201);
		const over = await upload(user.token, project.id, "c.png", "image/png", pngBytes(60 * 1024));
		expect(over.status).toBe(413);
		expect(await over.json()).toMatchObject({ error: { code: "storage_quota_exceeded", usedBytes: 120 * 1024, quotaBytes: 160 * 1024 } });

		// The quota is per account, across projects.
		const second = await createProject(user.token);
		expect((await upload(user.token, second.id, "d.png", "image/png", pngBytes(60 * 1024))).status).toBe(413);
		expect((await upload(user.token, second.id, "small.png", "image/png", pngBytes(1024))).status).toBe(201);

		// Deleting frees quota.
		const list = (await (await api(`/api/projects/${project.id}/assets`, { token: user.token })).json()) as any;
		expect((await api(`/api/projects/${project.id}/assets/${list.assets[0].id}`, { token: user.token, method: "DELETE" })).status).toBe(204);
		expect((await upload(user.token, project.id, "c.png", "image/png", pngBytes(30 * 1024))).status).toBe(201);

		const third = await createProject(user.token);
		for (let i = 0; i < 6; i++) expect((await upload(user.token, third.id, `t${i}.png`, "image/png", pngBytes(16))).status).toBe(201);
		const tooMany = await upload(user.token, third.id, "t7.png", "image/png", pngBytes(16));
		expect(tooMany.status).toBe(409);
		expect(await errorCode(tooMany)).toBe("asset_limit");
	});

	it("does not let two racing uploads both take the last of the quota", async () => {
		expect((await upload(user.token, project.id, "base.png", "image/png", pngBytes(64 * 1024))).status).toBe(201);
		expect((await upload(user.token, project.id, "base2.png", "image/png", pngBytes(40 * 1024))).status).toBe(201);
		// 56 KiB left; four uploads of 40 KiB race for it.
		const results = await Promise.all(Array.from({ length: 4 }, (_, i) => upload(user.token, project.id, `race${i}.png`, "image/png", pngBytes(40 * 1024))));
		expect(results.map((response) => response.status).sort()).toEqual([201, 413, 413, 413]);
		const me = (await (await api("/api/me", { token: user.token })).json()) as any;
		expect(me.storage.bytes).toBe(144 * 1024);
	});
});

describe("asset download", () => {
	it("serves bytes with validators, safe headers, 304 and ranges", async () => {
		const bytes = pngBytes(2000);
		const { asset } = (await (await upload(user.token, project.id, "tex.png", "image/png", bytes)).json()) as any;
		const path = `/api/projects/${project.id}/assets/${asset.id}`;

		const full = await api(path, { token: user.token });
		expect(full.status).toBe(200);
		expect(new Uint8Array(await full.arrayBuffer())).toEqual(bytes);
		expect(full.headers.get("content-type")).toBe("image/png");
		expect(full.headers.get("content-length")).toBe("2000");
		expect(full.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
		expect(full.headers.get("x-content-type-options")).toBe("nosniff");
		expect(full.headers.get("content-security-policy")).toContain("sandbox");
		expect(full.headers.get("content-disposition")).toContain("inline");
		const etag = full.headers.get("etag")!;
		expect(etag).toMatch(/^"/);

		const cached = await api(path, { token: user.token, headers: { "if-none-match": etag } });
		expect(cached.status).toBe(304);
		expect(await cached.text()).toBe("");

		const range = await api(path, { token: user.token, headers: { range: "bytes=10-19" } });
		expect(range.status).toBe(206);
		expect(range.headers.get("content-range")).toBe("bytes 10-19/2000");
		expect(new Uint8Array(await range.arrayBuffer())).toEqual(bytes.slice(10, 20));

		const tail = await api(path, { token: user.token, headers: { range: "bytes=-5" } });
		expect(tail.status).toBe(206);
		expect(tail.headers.get("content-range")).toBe("bytes 1995-1999/2000");
		expect(new Uint8Array(await tail.arrayBuffer())).toEqual(bytes.slice(1995));

		const head = await api(path, { token: user.token, method: "HEAD" });
		expect(head.status).toBe(200);
		expect(await head.text()).toBe("");

		expect((await api(path, { token: user.token, method: "DELETE" })).status).toBe(204);
		expect((await api(path, { token: user.token })).status).toBe(404);
		expect((await api(path, { token: user.token, method: "DELETE" })).status).toBe(404);
		expect(await stored()).toHaveLength(0);
	});

	it("sends non-renderable types as downloads", async () => {
		const { asset } = (await (await upload(user.token, project.id, "buffer.bin", "application/octet-stream", new Uint8Array([1, 2, 3]))).json()) as any;
		const response = await api(`/api/projects/${project.id}/assets/${asset.id}`, { token: user.token });
		expect(response.headers.get("content-disposition")).toBe("attachment; filename*=UTF-8''buffer.bin");
		await response.arrayBuffer();
	});
});

describe("audio import (exported from Pulse Studio)", () => {
	it("accepts audio with provenance and applies the same limits as assets", async () => {
		const wav = wavBytes(4096);
		const response = await upload(user.token, project.id, "loop.wav", "audio/x-wav", wav, "audio", "&title=Tense%20loop&credits=Made%20in%20Pulse%20Studio&license=own%20work");
		expect(response.status).toBe(201);
		const { asset } = (await response.json()) as any;
		expect(asset).toMatchObject({ kind: "audio", contentType: "audio/wav", size: 4096, meta: { source: "pulse", title: "Tense loop", credits: "Made in Pulse Studio", license: "own work" } });

		const mp3 = new Uint8Array(512);
		mp3.set(new TextEncoder().encode("ID3"));
		expect((await upload(user.token, project.id, "song.mp3", "audio/mpeg", mp3, "audio")).status).toBe(201);

		// Not audio, wrong bytes, too large: refused like any asset.
		expect(await errorCode(await upload(user.token, project.id, "pic.png", "image/png", pngBytes(), "audio"))).toBe("type_not_allowed");
		expect(await errorCode(await upload(user.token, project.id, "fake.wav", "audio/wav", pngBytes(), "audio"))).toBe("content_mismatch");
		expect(await errorCode(await upload(user.token, project.id, "long.wav", "audio/wav", wavBytes(64 * 1024 + 4), "audio"))).toBe("asset_too_large");

		const audioOnly = (await (await api(`/api/projects/${project.id}/assets?kind=audio`, { token: user.token })).json()) as any;
		expect(audioOnly.assets.map((a: any) => a.name).sort()).toEqual(["loop.wav", "song.mp3"]);

		const played = await api(`/api/projects/${project.id}/assets/${asset.id}`, { token: user.token, headers: { range: "bytes=0-11" } });
		expect(played.status).toBe(206);
		expect(new TextDecoder().decode(new Uint8Array(await played.arrayBuffer()).slice(8, 12))).toBe("WAVE");
	});
});

describe("stock catalog", () => {
	it("is listed for signed-in users, served publicly, and has no write route", async () => {
		const tag = unique("pack");
		await env.BUCKET.put(`catalog/${tag}/crate.glb`, glb(128), { httpMetadata: { contentType: "model/gltf-binary" }, customMetadata: { name: "crate.glb" } });
		await env.BUCKET.put(`catalog/${tag}/readme.json`, '{"license":"CC BY 4.0"}', { httpMetadata: { contentType: "application/json" } });

		const list = (await (await api(`/api/catalog?prefix=${tag}/`, { token: user.token })).json()) as any;
		expect(list.objects.map((o: any) => o.key)).toEqual([`${tag}/crate.glb`, `${tag}/readme.json`]);
		expect(list.objects[0]).toMatchObject({ size: 128, contentType: "model/gltf-binary", url: `/catalog/${tag}/crate.glb` });

		// Public, cacheable, readable from any origin, no session involved.
		const open = await api(`/catalog/${tag}/crate.glb`, { headers: { origin: "https://someone-elses-game.example" } });
		expect(open.status).toBe(200);
		expect(open.headers.get("cache-control")).toBe("public, max-age=86400");
		expect(open.headers.get("access-control-allow-origin")).toBe("*");
		expect((await open.arrayBuffer()).byteLength).toBe(128);

		expect((await api(`/catalog/${tag}/missing.glb`)).status).toBe(404);
		// The catalog route cannot be steered into tenant data.
		const tenantKey = `accounts/${user.account.id}/projects/${project.id}/assets/x`;
		await env.BUCKET.put(tenantKey, "private");
		expect((await api(`/catalog/..%2F${encodeURIComponent(tenantKey)}`)).status).toBe(404);
		expect((await api(`/catalog/../${tenantKey}`)).status).toBe(404);
		for (const method of ["POST", "PUT", "DELETE"]) {
			expect((await api(`/catalog/${tag}/crate.glb`, { method, token: user.token, body: method === "DELETE" ? undefined : "x" })).status, method).toBe(405);
		}
		expect((await env.BUCKET.head(`catalog/${tag}/crate.glb`))?.size).toBe(128);
	});
});
