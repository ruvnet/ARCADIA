/**
 * Project index (D1) and the per-project document routes (ProjectDO).
 *
 * D1 holds only what has to be listed or searched across projects. The world
 * document, its history, checkpoints and chat live in the project's Durable Object.
 */

import { WS_PROTOCOL } from "../auth";
import { getAccount } from "../auth/accounts";
import { badRequest, HttpError, json, MAX_JSON_DEPTH, notFound, optionalString, rawJson, readJsonObject, requiredString, withinDepth } from "../http";
import { isValidClientId, projectPrefix, routeKey } from "../ids";
import { accountStub, actorOf, projectIdent, projectStub, type AuthedContext } from "../router";
import { deletePrefix, intParam, PROJECT_COLUMNS, requireProject, type ProjectRow } from "./shared";

function toProject(row: ProjectRow, version = row.version) {
	return {
		id: row.id,
		name: row.name,
		description: row.description,
		version,
		createdAt: row.created_at,
		updatedAt: row.updated_at,
		published: row.slug ? { slug: row.slug, version: row.published_version, url: `/play/${row.slug}` } : null,
	};
}

// --- account ----------------------------------------------------------------

export async function me(c: AuthedContext): Promise<Response> {
	const [account, usage, totals] = await Promise.all([
		getAccount(c.env, c.session.accountId),
		accountStub(c).usage(),
		c.env.DB.prepare(
			`SELECT (SELECT COUNT(*) FROM projects WHERE account_id = ?1) AS projects,
			        (SELECT COUNT(*) FROM assets WHERE account_id = ?1 AND status = 'ready') AS assets,
			        (SELECT COALESCE(SUM(size), 0) FROM assets WHERE account_id = ?1) AS bytes`,
		)
			.bind(c.session.accountId)
			.first<{ projects: number; assets: number; bytes: number }>(),
	]);
	if (!account) throw new HttpError(401, "account_not_found", "This session's account no longer exists");
	return json({
		account,
		session: { provider: c.session.provider, expiresAt: c.session.expiresAt },
		usage: { day: usage.day, tokens: usage.tokens, chatRequests: usage.requests, resetAt: usage.resetAt },
		storage: { bytes: totals?.bytes ?? 0, assets: totals?.assets ?? 0, projects: totals?.projects ?? 0 },
		limits: {
			dailyTokenBudget: usage.limits.dailyTokenBudget,
			ratePerMinute: usage.limits.ratePerMinute,
			rateBurst: usage.limits.rateBurst,
			storageQuotaBytes: c.limits.storageQuotaBytes,
			maxAssetBytes: c.limits.maxAssetBytes,
			maxProjects: c.limits.maxProjects,
			maxWorldBytes: c.limits.maxWorldBytes,
		},
	});
}

// --- project index ----------------------------------------------------------

export async function listProjects(c: AuthedContext): Promise<Response> {
	const { results } = await c.env.DB.prepare(
		`SELECT ${PROJECT_COLUMNS} FROM projects p LEFT JOIN publications pub ON pub.project_id = p.id
		  WHERE p.account_id = ?1 ORDER BY p.updated_at DESC LIMIT 200`,
	)
		.bind(c.session.accountId)
		.all<ProjectRow>();
	return json({ projects: results.map((row) => toProject(row)) });
}

export async function createProject(c: AuthedContext): Promise<Response> {
	const body = await readJsonObject(c.request, c.limits.maxWorldBytes + c.limits.maxJsonBytes);
	const name = requiredString(body.name, "name", 80);
	const description = optionalString(body.description, "description", 500) ?? "";
	const world = body.world === undefined ? {} : body.world;
	if (!withinDepth(world)) throw badRequest("world_too_deep", `The world may nest at most ${MAX_JSON_DEPTH} levels`, { maxDepth: MAX_JSON_DEPTH });
	const worldJson = JSON.stringify(world);
	if (new TextEncoder().encode(worldJson).byteLength > c.limits.maxWorldBytes) {
		throw new HttpError(413, "world_too_large", `The world is larger than ${c.limits.maxWorldBytes} bytes`, { maxBytes: c.limits.maxWorldBytes });
	}

	const id = crypto.randomUUID();
	const now = Date.now();
	// The count check and the insert are one statement, so the project quota cannot be raced.
	const inserted = await c.env.DB.prepare(
		`INSERT INTO projects (id, account_id, name, description, version, created_at, updated_at)
		 SELECT ?1, ?2, ?3, ?4, 1, ?5, ?5
		  WHERE (SELECT COUNT(*) FROM projects WHERE account_id = ?2) < ?6`,
	)
		.bind(id, c.session.accountId, name, description, now, c.limits.maxProjects)
		.run()
		.catch((error: unknown) => {
			// A still-valid token whose account row is gone (accounts cannot be deleted through the API yet).
			if (error instanceof Error && /FOREIGN KEY/i.test(error.message)) {
				throw new HttpError(401, "account_not_found", "This session's account no longer exists");
			}
			throw error;
		});
	if (inserted.meta.changes !== 1) {
		throw new HttpError(409, "project_limit", `This account already has ${c.limits.maxProjects} projects`, { maxProjects: c.limits.maxProjects });
	}

	try {
		const created = await projectStub(c, id).create(projectIdent(c, id), worldJson, actorOf(c));
		if (!created.ok) throw new HttpError(created.reason === "too_large" ? 413 : 400, `world_${created.reason}`, created.message ?? "The world could not be stored");
	} catch (error) {
		await c.env.DB.prepare("DELETE FROM projects WHERE id = ?1 AND account_id = ?2").bind(id, c.session.accountId).run();
		throw error;
	}
	return json({ project: toProject({ id, name, description, version: 1, created_at: now, updated_at: now, slug: null, published_version: null }) }, 201);
}

export async function getProject(c: AuthedContext): Promise<Response> {
	const row = await requireProject(c);
	// The index keeps a cached version (refreshed at most every 30 s); ask the object for the exact one.
	const head = await projectStub(c, row.id).head(projectIdent(c, row.id));
	return json({ project: { ...toProject(row, head.version), checkpoints: head.checkpoints, liveConnections: head.connections } });
}

export async function updateProject(c: AuthedContext): Promise<Response> {
	const row = await requireProject(c);
	const body = await readJsonObject(c.request, c.limits.maxJsonBytes);
	const name = optionalString(body.name, "name", 80, 1) ?? row.name;
	const description = optionalString(body.description, "description", 500) ?? row.description;
	const now = Date.now();
	await c.env.DB.prepare("UPDATE projects SET name = ?1, description = ?2, updated_at = ?3 WHERE id = ?4 AND account_id = ?5")
		.bind(name, description, now, row.id, c.session.accountId)
		.run();
	return json({ project: toProject({ ...row, name, description, updated_at: now }) });
}

/**
 * Deletes a project and everything that belongs to it. The index row goes last, so a
 * request that fails half way leaves a project the owner can simply delete again.
 */
export async function deleteProject(c: AuthedContext): Promise<Response> {
	const row = await requireProject(c);
	if (row.slug) await c.env.ROUTES.delete(routeKey(row.slug));
	await deletePrefix(c.env, projectPrefix(c.session.accountId, row.id));
	await projectStub(c, row.id).destroy(projectIdent(c, row.id));
	// Asset and publication rows go with the project through ON DELETE CASCADE.
	await c.env.DB.prepare("DELETE FROM projects WHERE id = ?1 AND account_id = ?2").bind(row.id, c.session.accountId).run();
	return new Response(null, { status: 204 });
}

// --- world document ---------------------------------------------------------

export async function getWorld(c: AuthedContext): Promise<Response> {
	const row = await requireProject(c);
	const { version, json: world } = await projectStub(c, row.id).getWorld(projectIdent(c, row.id));
	const etag = `"v${version}"`;
	const headers = { etag, "x-arcadia-version": String(version) };
	if (c.request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
	return rawJson(`{"version":${version},"world":${world}}`, 200, headers);
}

export async function patchWorld(c: AuthedContext): Promise<Response> {
	const row = await requireProject(c);
	const body = await readJsonObject(c.request, c.limits.maxPatchBytes);
	if (typeof body.base !== "number" || !Number.isInteger(body.base) || body.base < 0) {
		throw badRequest("invalid_field", '"base" must be the integer version the patch was made against', { field: "base" });
	}
	if (!Array.isArray(body.patch)) throw badRequest("invalid_field", '"patch" must be an array of RFC 6902 operations', { field: "patch" });
	// +2 for the array of operations and the operation object around each value.
	if (!withinDepth(body.patch, MAX_JSON_DEPTH + 2)) {
		throw badRequest("patch_too_deep", `Patch values may nest at most ${MAX_JSON_DEPTH} levels`, { maxDepth: MAX_JSON_DEPTH });
	}

	const result = await projectStub(c, row.id).applyPatch(projectIdent(c, row.id), body.base, JSON.stringify(body.patch), actorOf(c));
	if (result.ok) return json({ version: result.version }, 200, { "x-arcadia-version": String(result.version) });
	switch (result.reason) {
		case "conflict":
			throw new HttpError(409, "version_conflict", `The world is at version ${result.version}, not ${body.base}`, { version: result.version });
		case "invalid":
			throw new HttpError(422, "patch_failed", result.message, { index: result.index, version: result.version });
		case "too_large":
			throw new HttpError(413, "world_too_large", `The patch would grow the world beyond ${result.maxBytes} bytes`, {
				maxBytes: result.maxBytes,
				version: result.version,
			});
	}
}

export async function listOps(c: AuthedContext): Promise<Response> {
	const row = await requireProject(c);
	const since = intParam(c.url.searchParams.get("since"), 0, "since");
	const limit = intParam(c.url.searchParams.get("limit"), 100, "limit");
	return json(await projectStub(c, row.id).listOps(projectIdent(c, row.id), since, limit));
}

// --- checkpoints ------------------------------------------------------------

function checkpointId(c: AuthedContext): number {
	const raw = c.params.checkpoint ?? "";
	if (!/^[1-9]\d{0,14}$/.test(raw)) throw notFound("checkpoint_not_found", "Checkpoint not found");
	return Number(raw);
}

export async function listCheckpoints(c: AuthedContext): Promise<Response> {
	const row = await requireProject(c);
	return json({ checkpoints: await projectStub(c, row.id).listCheckpoints(projectIdent(c, row.id)) });
}

export async function createCheckpoint(c: AuthedContext): Promise<Response> {
	const row = await requireProject(c);
	const body = await readJsonObject(c.request, c.limits.maxJsonBytes);
	const label = requiredString(body.label, "label", 120);
	const result = await projectStub(c, row.id).createCheckpoint(projectIdent(c, row.id), label, actorOf(c));
	if (!result.ok) {
		throw new HttpError(409, "checkpoint_limit", `A project keeps at most ${result.max} checkpoints; delete one first`, { max: result.max });
	}
	return json({ checkpoint: result.checkpoint }, 201);
}

export async function restoreCheckpoint(c: AuthedContext): Promise<Response> {
	const row = await requireProject(c);
	const id = checkpointId(c);
	let base: number | null = null;
	if (c.request.headers.get("content-length") !== "0" && c.request.body) {
		const body = await readJsonObject(c.request, c.limits.maxJsonBytes);
		if (body.base !== undefined && body.base !== null) {
			if (typeof body.base !== "number" || !Number.isInteger(body.base)) throw badRequest("invalid_field", '"base" must be an integer', { field: "base" });
			base = body.base;
		}
	}
	const result = await projectStub(c, row.id).restoreCheckpoint(projectIdent(c, row.id), id, base, actorOf(c));
	if (result.ok) return json({ version: result.version, checkpoint: result.checkpoint }, 200, { "x-arcadia-version": String(result.version) });
	if (result.reason === "not_found") throw notFound("checkpoint_not_found", "Checkpoint not found");
	throw new HttpError(409, "version_conflict", `The world is at version ${result.version}, not ${base}`, { version: result.version });
}

export async function deleteCheckpoint(c: AuthedContext): Promise<Response> {
	const row = await requireProject(c);
	const deleted = await projectStub(c, row.id).deleteCheckpoint(projectIdent(c, row.id), checkpointId(c));
	if (!deleted) throw notFound("checkpoint_not_found", "Checkpoint not found");
	return new Response(null, { status: 204 });
}

// --- live socket ------------------------------------------------------------

/**
 * Builds the request a Durable Object receives for a WebSocket upgrade. Nothing from
 * the client is forwarded except the handshake headers; identity headers are set here
 * from the verified session, so a client cannot spoof them.
 */
export function upgradeRequest(c: AuthedContext, extra: Record<string, string>): Request {
	if ((c.request.headers.get("upgrade") ?? "").toLowerCase() !== "websocket") {
		throw new HttpError(426, "upgrade_required", "This endpoint is a WebSocket", undefined, { upgrade: "websocket" });
	}
	const headers = new Headers({ upgrade: "websocket", connection: "Upgrade" });
	for (const name of ["sec-websocket-key", "sec-websocket-version", "sec-websocket-extensions"]) {
		const value = c.request.headers.get(name);
		if (value) headers.set(name, value);
	}
	// Tell the object whether the client asked for our subprotocol, but never pass the token on.
	const offered = (c.request.headers.get("sec-websocket-protocol") ?? "").split(",").map((value) => value.trim());
	if (offered.includes(WS_PROTOCOL)) headers.set("sec-websocket-protocol", WS_PROTOCOL);
	headers.set("x-arcadia-account", c.session.accountId);
	headers.set("x-arcadia-name", encodeURIComponent(c.session.name));
	for (const [name, value] of Object.entries(extra)) headers.set(name, value);
	return new Request(c.url.toString(), { headers });
}

export async function live(c: AuthedContext): Promise<Response> {
	const row = await requireProject(c);
	const client = c.url.searchParams.get("client") ?? "";
	const extra: Record<string, string> = { "x-arcadia-project": row.id };
	if (isValidClientId(client)) extra["x-arcadia-client"] = client;
	return projectStub(c, row.id).fetch(upgradeRequest(c, extra));
}
