/**
 * Assets: bytes in R2 under the owner's prefix, one index row per asset in D1.
 *
 * Uploads go through the Worker so that size, type and quota are enforced before a
 * byte is stored. That caps a file at the zone's request-body limit (100 MB on
 * Free/Pro); see README for the presigned direct-to-R2 path that larger files need.
 */

import { badRequest, HttpError, json, notFound, PUBLIC_CORS } from "../http";
import { assetKey, CATALOG_PREFIX, requireUuid, sanitizeFileName } from "../ids";
import { allowedTypes, checkContent, isInlineSafe, normalizeContentType, SNIFF_BYTES, type AssetKind } from "../lib/sniff";
import type { AuthedContext, BaseContext } from "../router";
import { requireProject } from "./shared";

interface AssetRow {
	id: string;
	project_id: string;
	kind: string;
	name: string;
	content_type: string;
	size: number;
	meta: string | null;
	created_at: number;
}

const PENDING_TTL_MS = 60 * 60 * 1000;
const OWNER_CACHE = "private, max-age=31536000, immutable";
const PUBLISHED_CACHE = "public, max-age=31536000, immutable";
const CATALOG_CACHE = "public, max-age=86400";

function toAsset(row: AssetRow) {
	return {
		id: row.id,
		kind: row.kind,
		name: row.name,
		contentType: row.content_type,
		size: row.size,
		meta: row.meta ? (JSON.parse(row.meta) as Record<string, string>) : null,
		createdAt: row.created_at,
		url: `/api/projects/${row.project_id}/assets/${row.id}`,
	};
}

function concat(chunks: Uint8Array[]): Uint8Array {
	if (chunks.length === 1) return chunks[0] as Uint8Array;
	const out = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0));
	let offset = 0;
	for (const chunk of chunks) {
		out.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return out;
}

/** Optional provenance for imported audio (who made it, under what terms). */
function provenance(c: AuthedContext): Record<string, string> {
	const meta: Record<string, string> = { source: "pulse" };
	for (const field of ["source", "title", "credits", "license", "sourceUrl"]) {
		const value = c.url.searchParams.get(field);
		if (value === null) continue;
		const trimmed = value.trim();
		if (trimmed.length > 300) throw badRequest("invalid_parameter", `"${field}" is longer than 300 characters`);
		if (trimmed.length > 0) meta[field] = trimmed;
	}
	return meta;
}

/** Removes uploads of this account that never completed, so they stop holding quota. */
async function sweepPending(c: AuthedContext): Promise<void> {
	const { results } = await c.env.DB.prepare(
		"SELECT id, project_id FROM assets WHERE account_id = ?1 AND status = 'pending' AND created_at < ?2 LIMIT 20",
	)
		.bind(c.session.accountId, Date.now() - PENDING_TTL_MS)
		.all<{ id: string; project_id: string }>();
	for (const row of results) {
		await c.env.BUCKET.delete(assetKey(c.session.accountId, row.project_id, row.id));
		await c.env.DB.prepare("DELETE FROM assets WHERE id = ?1 AND account_id = ?2 AND status = 'pending'").bind(row.id, c.session.accountId).run();
	}
}

async function storeUpload(c: AuthedContext, kind: AssetKind): Promise<Response> {
	const project = await requireProject(c);
	const accountId = c.session.accountId;

	const rawName = c.url.searchParams.get("name");
	if (!rawName) throw badRequest("missing_parameter", 'Pass the file name in the query string: "?name=tree.glb"');
	const name = sanitizeFileName(rawName);

	const declaredLength = c.request.headers.get("content-length");
	if (declaredLength === null || !/^\d{1,15}$/.test(declaredLength)) {
		// A body of unknown length is not read at all.
		await c.request.body?.cancel("length required").catch(() => {});
		throw new HttpError(411, "length_required", "Uploads need a Content-Length header");
	}
	const size = Number(declaredLength);
	if (size === 0 || !c.request.body) throw badRequest("empty_body", "The upload is empty");
	if (size > c.limits.maxAssetBytes) {
		throw new HttpError(413, "asset_too_large", `Files are limited to ${c.limits.maxAssetBytes} bytes`, { maxBytes: c.limits.maxAssetBytes });
	}
	const allowed = allowedTypes(kind);
	if (!allowed.includes(normalizeContentType(c.request.headers.get("content-type")))) {
		throw new HttpError(415, "type_not_allowed", "This content type is not accepted here", { allowed });
	}

	// Look at the first bytes before anything is reserved or stored.
	const reader = c.request.body.getReader();
	const first: Uint8Array[] = [];
	let buffered = 0;
	while (buffered < SNIFF_BYTES) {
		const { done, value } = await reader.read();
		if (done) break;
		first.push(value);
		buffered += value.byteLength;
	}
	const head = first.length > 0 ? concat(first) : new Uint8Array(0);
	const check = checkContent(kind, c.request.headers.get("content-type"), name, head.subarray(0, 64));
	if (!check.ok) {
		await reader.cancel(check.reason).catch(() => {});
		throw new HttpError(415, check.reason, "The file does not match its declared content type or name", { allowed });
	}

	await sweepPending(c);

	// Reserve the bytes. Quota check and insert are one statement, so two uploads
	// racing for the last megabyte cannot both win.
	const id = crypto.randomUUID();
	const key = assetKey(accountId, project.id, id);
	const meta = kind === "audio" ? JSON.stringify(provenance(c)) : null;
	const now = Date.now();
	const reserved = await c.env.DB.prepare(
		`INSERT INTO assets (id, account_id, project_id, kind, name, content_type, size, status, meta, created_at)
		 SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, 'pending', ?8, ?9
		  WHERE (SELECT COALESCE(SUM(size), 0) FROM assets WHERE account_id = ?2) + ?7 <= ?10
		    AND (SELECT COUNT(*) FROM assets WHERE account_id = ?2 AND project_id = ?3) < ?11`,
	)
		.bind(id, accountId, project.id, kind, name, check.type, size, meta, now, c.limits.storageQuotaBytes, c.limits.maxAssetsPerProject)
		.run();
	if (reserved.meta.changes !== 1) {
		await reader.cancel("quota").catch(() => {});
		const used = await c.env.DB.prepare("SELECT COALESCE(SUM(size), 0) AS bytes FROM assets WHERE account_id = ?1").bind(accountId).first<{ bytes: number }>();
		if ((used?.bytes ?? 0) + size > c.limits.storageQuotaBytes) {
			throw new HttpError(413, "storage_quota_exceeded", "This upload would exceed the account's storage quota", {
				usedBytes: used?.bytes ?? 0,
				quotaBytes: c.limits.storageQuotaBytes,
			});
		}
		throw new HttpError(409, "asset_limit", `A project holds at most ${c.limits.maxAssetsPerProject} assets`, { max: c.limits.maxAssetsPerProject });
	}

	try {
		// R2 needs a stream of known length. FixedLengthStream also fails the upload if the
		// body turns out shorter or longer than the Content-Length that was checked above.
		const body = new ReadableStream<Uint8Array>({
			start(controller) {
				if (head.byteLength > 0) controller.enqueue(head);
			},
			async pull(controller) {
				const { done, value } = await reader.read();
				if (done) controller.close();
				else controller.enqueue(value);
			},
			cancel(reason) {
				return reader.cancel(reason);
			},
		}).pipeThrough(new FixedLengthStream(size));
		const stored = await c.env.BUCKET.put(key, body, {
			httpMetadata: { contentType: check.type },
			customMetadata: { name, kind },
		});
		if (stored.size !== size) throw new Error("stored size differs from Content-Length");
		await c.env.DB.prepare("UPDATE assets SET status = 'ready' WHERE id = ?1 AND account_id = ?2").bind(id, accountId).run();
	} catch (error) {
		await c.env.BUCKET.delete(key).catch(() => {});
		await c.env.DB.prepare("DELETE FROM assets WHERE id = ?1 AND account_id = ?2").bind(id, accountId).run();
		if (error instanceof HttpError) throw error;
		throw badRequest("upload_failed", "The upload did not complete; the body must be exactly Content-Length bytes");
	}

	return json(
		{
			asset: toAsset({ id, project_id: project.id, kind, name, content_type: check.type, size, meta, created_at: now }),
		},
		201,
	);
}

export const uploadAsset = (c: AuthedContext) => storeUpload(c, "asset");
/** POST /api/projects/:id/audio: an audio file the user exported from Pulse Studio. */
export const importAudio = (c: AuthedContext) => storeUpload(c, "audio");

export async function listAssets(c: AuthedContext): Promise<Response> {
	const project = await requireProject(c);
	const kind = c.url.searchParams.get("kind");
	const { results } = await c.env.DB.prepare(
		`SELECT id, project_id, kind, name, content_type, size, meta, created_at FROM assets
		  WHERE account_id = ?1 AND project_id = ?2 AND status = 'ready' AND (?3 IS NULL OR kind = ?3)
		  ORDER BY created_at DESC, id LIMIT 1000`,
	)
		.bind(c.session.accountId, project.id, kind === "audio" || kind === "asset" ? kind : null)
		.all<AssetRow>();
	return json({ assets: results.map(toAsset) });
}

export async function deleteAsset(c: AuthedContext): Promise<Response> {
	const projectId = requireUuid(c.params.id, "project");
	const assetId = requireUuid(c.params.asset, "asset");
	const deleted = await c.env.DB.prepare("DELETE FROM assets WHERE id = ?1 AND account_id = ?2 AND project_id = ?3 RETURNING id")
		.bind(assetId, c.session.accountId, projectId)
		.first<{ id: string }>();
	if (!deleted) throw notFound("asset_not_found", "Asset not found");
	await c.env.BUCKET.delete(assetKey(c.session.accountId, projectId, assetId));
	return new Response(null, { status: 204 });
}

const hasBody = (object: R2Object | R2ObjectBody): object is R2ObjectBody => "body" in object && object.body != null;

/**
 * Streams an R2 object with validators (ETag, If-None-Match, Range) and headers that
 * make user-supplied bytes inert: fixed type, no sniffing, and a CSP sandbox in case a
 * browser is ever pointed straight at the URL.
 */
export async function serveObject(request: Request, env: Env, key: string, cacheControl: string, extra: Record<string, string> = {}): Promise<Response> {
	let object: R2ObjectBody | R2Object | null;
	try {
		// HEAD needs metadata only; do not open a body just to throw it away.
		object = request.method === "HEAD" ? await env.BUCKET.head(key) : await env.BUCKET.get(key, { onlyIf: request.headers, range: request.headers });
	} catch {
		throw new HttpError(416, "range_not_satisfiable", "The requested range cannot be served");
	}
	if (!object) throw notFound("asset_not_found", "Asset not found");

	const type = object.httpMetadata?.contentType ?? "application/octet-stream";
	const headers = new Headers(extra);
	headers.set("content-type", type);
	headers.set("etag", object.httpEtag);
	headers.set("last-modified", object.uploaded.toUTCString());
	headers.set("cache-control", cacheControl);
	headers.set("accept-ranges", "bytes");
	headers.set("x-content-type-options", "nosniff");
	headers.set("content-security-policy", "default-src 'none'; sandbox");
	headers.set("cross-origin-resource-policy", "cross-origin");
	const fileName = encodeURIComponent(object.customMetadata?.name ?? key.split("/").pop() ?? "file");
	headers.set("content-disposition", `${isInlineSafe(type) ? "inline" : "attachment"}; filename*=UTF-8''${fileName}`);

	if (request.method === "HEAD") {
		headers.set("content-length", String(object.size));
		return new Response(null, { status: 200, headers });
	}
	if (!hasBody(object)) {
		// R2 returns metadata only when a precondition from the request did not hold.
		const revalidation = request.headers.has("if-none-match") || request.headers.has("if-modified-since");
		return new Response(null, { status: revalidation ? 304 : 412, headers });
	}
	const range = object.range as { offset?: number; length?: number; suffix?: number } | undefined;
	if (range && request.headers.has("range")) {
		const length = range.suffix !== undefined ? Math.min(range.suffix, object.size) : (range.length ?? object.size - (range.offset ?? 0));
		const offset = range.suffix !== undefined ? object.size - length : (range.offset ?? 0);
		if (length < object.size) {
			headers.set("content-range", `bytes ${offset}-${offset + length - 1}/${object.size}`);
			headers.set("content-length", String(length));
			return new Response(object.body, { status: 206, headers });
		}
	}
	headers.set("content-length", String(object.size));
	return new Response(object.body, { status: 200, headers });
}

/** GET /api/projects/:id/assets/:asset. The key is built from the session's account id. */
export async function getAsset(c: AuthedContext): Promise<Response> {
	const projectId = requireUuid(c.params.id, "project");
	const assetId = requireUuid(c.params.asset, "asset");
	// The id never changes its content, so the owner's browser may keep it for good.
	return serveObject(c.request, c.env, assetKey(c.session.accountId, projectId, assetId), OWNER_CACHE);
}

/** Serves an asset of a published project to anyone. Called by the public play route. */
export function servePublishedAsset(c: BaseContext, accountId: string, projectId: string, assetId: string): Promise<Response> {
	return serveObject(c.request, c.env, assetKey(accountId, projectId, assetId), PUBLISHED_CACHE, PUBLIC_CORS);
}

// --- shared stock catalog (read-only) ----------------------------------------

function catalogKey(rest: string): string {
	if (rest.length === 0 || rest.length > 512 || rest.includes("\\") || rest.split("/").some((part) => part === "" || part === "." || part === "..")) {
		throw notFound("asset_not_found", "Asset not found");
	}
	return `${CATALOG_PREFIX}${rest}`;
}

/** GET /api/catalog: lists stock assets. There is no route that writes to the catalog. */
export async function listCatalog(c: AuthedContext): Promise<Response> {
	const sub = c.url.searchParams.get("prefix") ?? "";
	const limit = Math.min(Math.max(1, Number(c.url.searchParams.get("limit") ?? 100) || 100), 1000);
	const cursor = c.url.searchParams.get("cursor");
	const prefix = sub === "" ? CATALOG_PREFIX : catalogKey(sub.replace(/\/+$/, "")) + (sub.endsWith("/") ? "/" : "");
	const page = await c.env.BUCKET.list({ prefix, limit, include: ["httpMetadata"], ...(cursor ? { cursor } : {}) });
	return json({
		objects: page.objects.map((object) => ({
			key: object.key.slice(CATALOG_PREFIX.length),
			size: object.size,
			contentType: object.httpMetadata?.contentType ?? null,
			etag: object.httpEtag,
			uploaded: object.uploaded.getTime(),
			url: `/catalog/${object.key.slice(CATALOG_PREFIX.length).split("/").map(encodeURIComponent).join("/")}`,
		})),
		cursor: page.truncated ? page.cursor : null,
	});
}

/** GET /catalog/<key>: public, cacheable read of a stock asset. */
export function getCatalogObject(c: BaseContext): Promise<Response> {
	return serveObject(c.request, c.env, catalogKey(c.params.rest ?? ""), CATALOG_CACHE, PUBLIC_CORS);
}
