import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { api, createProject, errorCode, login, patch, pngBytes, unique, upload, type Login } from "./helpers";

let user: Login;
beforeEach(async () => {
	user = await login();
});

const publish = (token: string, projectId: string, body: unknown = {}) => api(`/api/projects/${projectId}/publish`, { token, json: body });
const slugFor = (prefix: string) => unique(prefix).toLowerCase();

describe("publish and play", () => {
	it("snapshots the world to R2, writes a KV route and serves it publicly", async () => {
		const project = await createProject(user.token, "Kawabe Remix", { entities: [{ id: "bridge" }], sky: "dusk" });
		await patch(user.token, project.id, 1, [{ op: "add", path: "/entities/-", value: { id: "boat" } }]);
		const slug = slugFor("kawabe");

		const response = await publish(user.token, project.id, { slug, runtime: "0.2.0" });
		expect(response.status).toBe(200);
		const published = (await response.json()) as any;
		expect(published).toMatchObject({ slug, version: 2, runtime: "0.2.0", title: "Kawabe Remix", url: `/play/${slug}` });

		// Storage: an immutable snapshot under the owner's prefix, and the route in KV.
		const key = `accounts/${user.account.id}/projects/${project.id}/published/v2.json`;
		expect(await (await env.BUCKET.get(key))!.json()).toEqual({ entities: [{ id: "bridge" }, { id: "boat" }], sky: "dusk" });
		expect(await env.ROUTES.get(`route:${slug}`, "json")).toMatchObject({ a: user.account.id, p: project.id, v: 2, key, runtime: "0.2.0" });

		// Played with no session at all, from any origin.
		const play = await api(`/play/${slug}`, { headers: { origin: "https://players.example" } });
		expect(play.status).toBe(200);
		expect(play.headers.get("access-control-allow-origin")).toBe("*");
		expect(play.headers.get("cache-control")).toBe("public, max-age=60");
		expect(play.headers.get("etag")).toBe(`"${slug}-v2"`);
		const game = (await play.json()) as any;
		expect(game).toEqual({
			slug,
			title: "Kawabe Remix",
			version: 2,
			publishedAt: published.publishedAt,
			runtime: { version: "0.2.0", current: "0.1.0" },
			assets: `/play/${slug}/assets/`,
			catalog: "/catalog/",
			world: { entities: [{ id: "bridge" }, { id: "boat" }], sky: "dusk" },
		});
		// No tenant identifiers leak to players.
		expect(JSON.stringify(game)).not.toContain(user.account.id);
		expect(JSON.stringify(game)).not.toContain(project.id);

		expect((await api(`/play/${slug}`, { headers: { "if-none-match": `"${slug}-v2"` } })).status).toBe(304);
		expect((await api(`/play/${slug}`, { method: "HEAD" })).status).toBe(200);
		expect((await api(`/play/${slug}`, { method: "POST", body: "x" })).status).toBe(405);
		expect((await api(`/play/${slug}`, { method: "OPTIONS" })).status).toBe(204);

		const status = (await (await api(`/api/projects/${project.id}/publish`, { token: user.token })).json()) as any;
		expect(status.published).toMatchObject({ slug, version: 2 });
		const listed = (await (await api("/api/projects", { token: user.token })).json()) as any;
		expect(listed.projects[0].published).toEqual({ slug, version: 2, url: `/play/${slug}` });
	});

	it("keeps serving the published version until the owner publishes again", async () => {
		const project = await createProject(user.token, unique("p"), { level: 1 });
		const slug = slugFor("levels");
		await publish(user.token, project.id, { slug });

		await patch(user.token, project.id, 1, [{ op: "replace", path: "/level", value: 2 }]);
		expect(((await (await api(`/play/${slug}`)).json()) as any).world).toEqual({ level: 1 });

		const again = await publish(user.token, project.id);
		expect(await again.json()).toMatchObject({ slug, version: 2 });
		expect((await (await api(`/play/${slug}`)).json()) as any).toMatchObject({ version: 2, world: { level: 2 }, runtime: { version: "0.1.0" } });

		// The slug is fixed while published.
		const moved = await publish(user.token, project.id, { slug: slugFor("other") });
		expect(moved.status).toBe(409);
		expect(await errorCode(moved)).toBe("already_published");
	});

	it("keeps only the latest few snapshots", async () => {
		const project = await createProject(user.token, unique("p"), { n: 0 });
		const slug = slugFor("prune");
		for (let version = 1; version <= 5; version++) {
			expect((await publish(user.token, project.id, { slug })).status).toBe(200);
			await patch(user.token, project.id, version, [{ op: "replace", path: "/n", value: version }]);
		}
		const listed = await env.BUCKET.list({ prefix: `accounts/${user.account.id}/projects/${project.id}/published/` });
		expect(listed.objects.map((object) => object.key.split("/").pop()).sort()).toEqual(["v3.json", "v4.json", "v5.json"]);
	});

	it("generates a slug from the project name and validates requested slugs", async () => {
		const project = await createProject(user.token, "Đường đua số 1!");
		const generated = (await (await publish(user.token, project.id)).json()) as any;
		expect(generated.slug).toMatch(/^duong-dua-so-1-[0-9a-f]{6}$/);
		expect((await api(`/play/${generated.slug}`)).status).toBe(200);

		const second = await createProject(user.token);
		for (const bad of ["ab", "api", "play", "has_underscore", "double--dash", "-leading", "trailing-", "x".repeat(64)]) {
			const response = await publish(user.token, second.id, { slug: bad });
			expect(response.status, bad).toBe(400);
		}
		// Upper case is folded rather than refused.
		const folded = slugFor("MixedCase");
		expect(await (await publish(user.token, second.id, { slug: folded.toUpperCase() })).json()).toMatchObject({ slug: folded });
	});

	it("gives a slug to one project only, platform-wide", async () => {
		const slug = slugFor("contested");
		const mine = await createProject(user.token);
		expect((await publish(user.token, mine.id, { slug })).status).toBe(200);

		const rival = await login();
		const theirs = await createProject(rival.token, unique("p"), { rival: true });
		const taken = await publish(rival.token, theirs.id, { slug });
		expect(taken.status).toBe(409);
		expect(await errorCode(taken)).toBe("slug_taken");
		const mineToo = await createProject(user.token);
		expect((await publish(user.token, mineToo.id, { slug })).status).toBe(409);
		// The loser's attempt changed nothing.
		expect(((await (await api(`/play/${slug}`)).json()) as any).world).toEqual({});
		expect((await env.BUCKET.list({ prefix: `accounts/${rival.account.id}/` })).objects).toEqual([]);

		// Two first-time publishes racing for one slug: exactly one wins.
		const raced = slugFor("race");
		const results = await Promise.all([publish(user.token, mineToo.id, { slug: raced }), publish(rival.token, theirs.id, { slug: raced })]);
		expect(results.map((response) => response.status).sort()).toEqual([200, 409]);
	});

	it("serves the assets of a published project publicly, and only while it is published", async () => {
		const project = await createProject(user.token);
		const hidden = await createProject(user.token);
		const { asset } = (await (await upload(user.token, project.id, "sprite.png", "image/png", pngBytes(300))).json()) as any;
		const { asset: privateAsset } = (await (await upload(user.token, hidden.id, "draft.png", "image/png", pngBytes(300))).json()) as any;
		const slug = slugFor("assets");

		// Not reachable before publishing.
		expect((await api(`/play/${slug}/assets/${asset.id}`)).status).toBe(404);
		await publish(user.token, project.id, { slug });

		const open = await api(`/play/${slug}/assets/${asset.id}`, { headers: { origin: "https://players.example" } });
		expect(open.status).toBe(200);
		expect(open.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
		expect(open.headers.get("access-control-allow-origin")).toBe("*");
		expect(open.headers.get("x-content-type-options")).toBe("nosniff");
		expect(new Uint8Array(await open.arrayBuffer())).toEqual(pngBytes(300));

		// The slug only opens its own project: an unpublished project's asset stays private.
		expect((await api(`/play/${slug}/assets/${privateAsset.id}`)).status).toBe(404);
		expect((await api(`/play/${slug}/assets/not-a-uuid`)).status).toBe(404);
		expect((await api(`/api/projects/${hidden.id}/assets/${privateAsset.id}`)).status).toBe(401);

		expect((await api(`/api/projects/${project.id}/publish`, { token: user.token, method: "DELETE" })).status).toBe(204);
		expect((await api(`/play/${slug}/assets/${asset.id}`)).status).toBe(404);
		// The owner still has it.
		expect((await api(`/api/projects/${project.id}/assets/${asset.id}`, { token: user.token })).status).toBe(200);
	});

	it("unpublishes: the game is gone, the snapshots are deleted and the slug is free again", async () => {
		const project = await createProject(user.token, unique("p"), { v: 1 });
		const slug = slugFor("gone");
		await publish(user.token, project.id, { slug });
		expect((await api(`/play/${slug}`)).status).toBe(200);

		expect((await api(`/api/projects/${project.id}/publish`, { token: user.token, method: "DELETE" })).status).toBe(204);
		const gone = await api(`/play/${slug}`);
		expect(gone.status).toBe(404);
		expect(await errorCode(gone)).toBe("not_published");
		expect(await env.ROUTES.get(`route:${slug}`)).toBeNull();
		expect((await env.BUCKET.list({ prefix: `accounts/${user.account.id}/projects/${project.id}/published/` })).objects).toEqual([]);
		expect((await api(`/api/projects/${project.id}/publish`, { token: user.token, method: "DELETE" })).status).toBe(404);
		expect(((await (await api(`/api/projects/${project.id}/publish`, { token: user.token })).json()) as any).published).toBeNull();
		// The world itself is untouched.
		expect((await api(`/api/projects/${project.id}/world`, { token: user.token })).status).toBe(200);

		const next = await login();
		const theirs = await createProject(next.token, unique("p"), { v: 2 });
		expect((await publish(next.token, theirs.id, { slug })).status).toBe(200);
		expect(((await (await api(`/play/${slug}`)).json()) as any).world).toEqual({ v: 2 });
	});

	it("deleting a project takes its published game and all of its objects with it", async () => {
		const project = await createProject(user.token);
		await upload(user.token, project.id, "a.png", "image/png", pngBytes(100));
		const slug = slugFor("deleted");
		await publish(user.token, project.id, { slug });
		expect((await env.BUCKET.list({ prefix: `accounts/${user.account.id}/projects/${project.id}/` })).objects).toHaveLength(2);

		expect((await api(`/api/projects/${project.id}`, { token: user.token, method: "DELETE" })).status).toBe(204);
		expect((await api(`/play/${slug}`)).status).toBe(404);
		expect((await env.BUCKET.list({ prefix: `accounts/${user.account.id}/projects/${project.id}/` })).objects).toEqual([]);
		const rows = await env.DB.prepare(
			"SELECT (SELECT COUNT(*) FROM assets WHERE project_id = ?1) AS assets, (SELECT COUNT(*) FROM publications WHERE project_id = ?1) AS publications",
		)
			.bind(project.id)
			.first<{ assets: number; publications: number }>();
		expect(rows).toEqual({ assets: 0, publications: 0 });
	});

	it("answers unknown and malformed slugs with 404", async () => {
		expect((await api(`/play/${slugFor("nothing-here")}`)).status).toBe(404);
		expect((await api("/play/UPPER")).status).toBe(404);
		expect((await api("/play/a")).status).toBe(404);
		expect((await api("/play/")).status).toBe(404);
		expect((await api("/somewhere-else")).status).toBe(404);
	});
});
