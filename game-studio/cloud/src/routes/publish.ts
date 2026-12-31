/**
 * Publishing: an immutable snapshot of the world in R2 plus a KV route
 * `slug -> account / project / version`.
 *
 * D1 is the authority for who owns a slug (a primary key cannot be raced, KV can).
 * KV is the fast read path for players, and is allowed to be a little stale.
 */

import { HttpError, json, notFound, optionalString, PUBLIC_CORS, rawJson, readJsonObject } from "../http";
import { isUuid, isValidSlug, publishedKey, publishedPrefix, randomToken, routeKey, slugify } from "../ids";
import { projectIdent, projectStub, type AuthedContext, type BaseContext } from "../router";
import { servePublishedAsset } from "./assets";
import { deletePrefix, requireProject } from "./shared";

/** The value stored in KV under `route:<slug>`. Short keys: it is read on every play request. */
interface PublishedRoute {
	a: string; // account id
	p: string; // project id
	v: number; // world version
	key: string; // R2 key of the snapshot
	runtime: string; // runtime version the game was published for
	title: string;
	at: number; // published at, ms
}

const KEEP_SNAPSHOTS = 3;
const ROUTE_CACHE_TTL = 60;

function isUniqueViolation(error: unknown): boolean {
	return error instanceof Error && /UNIQUE constraint failed|SQLITE_CONSTRAINT/i.test(error.message);
}

/** POST /api/projects/:id/publish {slug?, runtime?, title?} */
export async function publish(c: AuthedContext): Promise<Response> {
	const project = await requireProject(c);
	const accountId = c.session.accountId;
	const body = c.request.body && c.request.headers.get("content-length") !== "0" ? await readJsonObject(c.request, c.limits.maxJsonBytes) : {};
	const requestedSlug = optionalString(body.slug, "slug", 63, 3)?.toLowerCase();
	const runtime = optionalString(body.runtime, "runtime", 40, 1) ?? c.env.RUNTIME_VERSION;
	const title = optionalString(body.title, "title", 120, 1) ?? project.name;
	if (requestedSlug !== undefined && !isValidSlug(requestedSlug)) {
		throw new HttpError(400, "invalid_slug", "A slug is 3 to 63 characters: lowercase letters, digits and single hyphens", { field: "slug" });
	}
	if (project.slug && requestedSlug && requestedSlug !== project.slug) {
		throw new HttpError(409, "already_published", `This project is published as "${project.slug}"; unpublish it before choosing another slug`, {
			slug: project.slug,
		});
	}

	const { version, json: world } = await projectStub(c, project.id).getWorld(projectIdent(c, project.id));
	const key = publishedKey(accountId, project.id, version);
	const now = Date.now();
	let slug = project.slug ?? requestedSlug;

	if (project.slug) {
		const updated = await c.env.DB.prepare(
			"UPDATE publications SET version = ?1, r2_key = ?2, runtime = ?3, title = ?4, published_at = ?5 WHERE project_id = ?6 AND account_id = ?7",
		)
			.bind(version, key, runtime, title, now, project.id, accountId)
			.run();
		if (updated.meta.changes !== 1) throw new HttpError(409, "publish_conflict", "The project was unpublished meanwhile; publish again");
	} else {
		// Claim the slug first. A generated slug gets a few tries; a requested one is taken or not.
		const stem = slugify(project.name) || "game";
		for (let attempt = 0; ; attempt++) {
			const candidate = requestedSlug ?? `${stem}-${randomToken(3)}`;
			try {
				await c.env.DB.prepare(
					"INSERT INTO publications (slug, project_id, account_id, version, r2_key, runtime, title, published_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
				)
					.bind(candidate, project.id, accountId, version, key, runtime, title, now)
					.run();
				slug = candidate;
				break;
			} catch (error) {
				if (!isUniqueViolation(error)) throw error;
				if (error instanceof Error && error.message.includes("project_id")) {
					throw new HttpError(409, "publish_conflict", "This project is being published by another request; try again");
				}
				if (requestedSlug !== undefined || attempt >= 4) {
					throw new HttpError(409, "slug_taken", "That slug is already in use", { slug: candidate });
				}
			}
		}
	}

	await c.env.BUCKET.put(key, world, {
		httpMetadata: { contentType: "application/json" },
		customMetadata: { name: `${slug}-v${version}.json`, kind: "published" },
	});
	const route: PublishedRoute = { a: accountId, p: project.id, v: version, key, runtime, title, at: now };
	await c.env.ROUTES.put(routeKey(slug as string), JSON.stringify(route));

	// Keep a few earlier snapshots: a KV read may still return the previous route for a minute.
	const listed = await c.env.BUCKET.list({ prefix: publishedPrefix(accountId, project.id), limit: 1000 });
	const stale = listed.objects
		.map((object) => ({ key: object.key, version: Number(/v(\d+)\.json$/.exec(object.key)?.[1] ?? -1) }))
		.sort((left, right) => right.version - left.version)
		.slice(KEEP_SNAPSHOTS)
		.map((entry) => entry.key);
	if (stale.length > 0) await c.env.BUCKET.delete(stale);

	return json({ slug, version, runtime, title, publishedAt: now, url: `/play/${slug}` });
}

/** GET /api/projects/:id/publish */
export async function publishStatus(c: AuthedContext): Promise<Response> {
	const project = await requireProject(c);
	const row = await c.env.DB.prepare("SELECT slug, version, runtime, title, published_at FROM publications WHERE project_id = ?1 AND account_id = ?2")
		.bind(project.id, c.session.accountId)
		.first<{ slug: string; version: number; runtime: string; title: string; published_at: number }>();
	if (!row) return json({ published: null });
	return json({ published: { slug: row.slug, version: row.version, runtime: row.runtime, title: row.title, publishedAt: row.published_at, url: `/play/${row.slug}` } });
}

/** DELETE /api/projects/:id/publish */
export async function unpublish(c: AuthedContext): Promise<Response> {
	const project = await requireProject(c);
	const row = await c.env.DB.prepare("DELETE FROM publications WHERE project_id = ?1 AND account_id = ?2 RETURNING slug")
		.bind(project.id, c.session.accountId)
		.first<{ slug: string }>();
	if (!row) throw notFound("not_published", "This project is not published");
	await c.env.ROUTES.delete(routeKey(row.slug));
	// Removing the snapshots makes the game unavailable at once, even where KV still has the old route.
	await deletePrefix(c.env, publishedPrefix(c.session.accountId, project.id));
	return new Response(null, { status: 204 });
}

async function resolve(c: BaseContext): Promise<{ slug: string; route: PublishedRoute }> {
	const slug = c.params.slug ?? "";
	if (!isValidSlug(slug)) throw notFound("not_published", "No published game at this address");
	const route = await c.env.ROUTES.get<PublishedRoute>(routeKey(slug), { type: "json", cacheTtl: ROUTE_CACHE_TTL });
	if (!route) throw notFound("not_published", "No published game at this address");
	return { slug, route };
}

/** GET /play/:slug: the published world plus runtime metadata. Public. */
export async function play(c: BaseContext): Promise<Response> {
	const { slug, route } = await resolve(c);
	const etag = `"${slug}-v${route.v}"`;
	const headers = { ...PUBLIC_CORS, etag, "cache-control": `public, max-age=${ROUTE_CACHE_TTL}` };
	if (c.request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
	const snapshot = await c.env.BUCKET.get(route.key);
	if (!snapshot) throw notFound("not_published", "No published game at this address");
	const meta = {
		slug,
		title: route.title,
		version: route.v,
		publishedAt: route.at,
		runtime: { version: route.runtime, current: c.env.RUNTIME_VERSION },
		assets: `/play/${slug}/assets/`,
		catalog: "/catalog/",
	};
	// Splice the stored world in as text; it is never parsed on the way through.
	return rawJson(`${JSON.stringify(meta).slice(0, -1)},"world":${await snapshot.text()}}`, 200, headers);
}

/** GET /play/:slug/assets/:asset: an asset of a published project. Public while published. */
export async function playAsset(c: BaseContext): Promise<Response> {
	const { route } = await resolve(c);
	const assetId = c.params.asset ?? "";
	if (!isUuid(assetId)) throw notFound("asset_not_found", "Asset not found");
	return servePublishedAsset(c, route.a, route.p, assetId);
}
