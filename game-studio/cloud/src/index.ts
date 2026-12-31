/**
 * Arcadia cloud: Worker entry point.
 *
 * One Worker serves every tenant. The tenant is never taken from the URL or the
 * body: it is the account id inside the verified session, and every Durable Object
 * name, R2 key and D1 query is derived from it (see ./ids.ts).
 *
 * Order of work for a request under /api:
 *   CORS allow-list -> route match -> session -> per-account rate limit -> handler.
 * Routes outside /api (/play, /catalog) are public, read-only and never see a session.
 */

import { authenticate, enabledProviders, handleAuthRoute } from "./auth";
import { API_VERSION, getLimits, list, SERVICE } from "./config";
import { corsHeaders, errorResponse, HttpError, json, originAllowed, preflightResponse, PUBLIC_CORS, withHeaders } from "./http";
import { accountStub, Router, type AuthedContext, type BaseContext } from "./router";
import { deleteAsset, getAsset, getCatalogObject, importAudio, listAssets, listCatalog, uploadAsset } from "./routes/assets";
import { chat, chatLog } from "./routes/chat";
import {
	createCheckpoint,
	createProject,
	deleteCheckpoint,
	deleteProject,
	getProject,
	getWorld,
	listCheckpoints,
	listOps,
	listProjects,
	live,
	me,
	patchWorld,
	restoreCheckpoint,
	updateProject,
} from "./routes/projects";
import { play, playAsset, publish, publishStatus, unpublish } from "./routes/publish";
import { pulsePlan, pulseSearch } from "./routes/pulse";
import { roomInfo, roomSocket } from "./routes/rooms";

export { AccountDO } from "./do/account";
export { ProjectDO } from "./do/project";
export { RoomDO } from "./do/room";

const MAX_URL_CHARS = 4096;

const api = new Router()
	// Public: liveness and which sign-in methods this deployment offers.
	.open("GET", "/api/health", (c) =>
		json({ ok: true, service: SERVICE, api: API_VERSION, runtime: c.env.RUNTIME_VERSION, auth: enabledProviders({ request: c.request, env: c.env, url: c.url }) }),
	)
	// Account
	.on("GET", "/api/me", me)
	// Project index
	.on("GET", "/api/projects", listProjects)
	.on("POST", "/api/projects", createProject, { cost: 2 })
	.on("GET", "/api/projects/:id", getProject)
	.on("PATCH", "/api/projects/:id", updateProject)
	.on("DELETE", "/api/projects/:id", deleteProject, { cost: 5 })
	// World document
	.on("GET", "/api/projects/:id/world", getWorld)
	.on("POST", "/api/projects/:id/patch", patchWorld)
	.on("GET", "/api/projects/:id/ops", listOps)
	.on("GET", "/api/projects/:id/checkpoints", listCheckpoints)
	.on("POST", "/api/projects/:id/checkpoints", createCheckpoint, { cost: 2 })
	.on("POST", "/api/projects/:id/checkpoints/:checkpoint/restore", restoreCheckpoint, { cost: 2 })
	.on("DELETE", "/api/projects/:id/checkpoints/:checkpoint", deleteCheckpoint)
	.on("GET", "/api/projects/:id/live", live, { cost: 2 })
	// Assets and audio
	.on("GET", "/api/projects/:id/assets", listAssets)
	.on("POST", "/api/projects/:id/assets", uploadAsset, { cost: 5 })
	.on("POST", "/api/projects/:id/audio", importAudio, { cost: 5 })
	.on("GET", "/api/projects/:id/assets/:asset", getAsset, { cost: 0.25 })
	.on("DELETE", "/api/projects/:id/assets/:asset", deleteAsset)
	.on("GET", "/api/catalog", listCatalog)
	// Chat
	.on("POST", "/api/projects/:id/chat", chat, { cost: 10 })
	.on("GET", "/api/projects/:id/chat", chatLog)
	// Publishing
	.on("GET", "/api/projects/:id/publish", publishStatus)
	.on("POST", "/api/projects/:id/publish", publish, { cost: 5 })
	.on("DELETE", "/api/projects/:id/publish", unpublish, { cost: 2 })
	// Pulse Studio proxy
	.on("GET", "/api/pulse/search", pulseSearch, { cost: 5 })
	.on("POST", "/api/pulse/plan", pulsePlan, { cost: 5 })
	// Multiplayer rooms
	.on("GET", "/api/rooms/:room", roomInfo)
	.on("GET", "/api/rooms/:room/ws", roomSocket, { cost: 2 });

/** The whole public surface: published games and the stock catalog. GET only. */
const publicRoutes = new Router()
	.open("GET", "/play/:slug", play)
	.open("GET", "/play/:slug/assets/:asset", playAsset)
	.open("GET", "/catalog/*", getCatalogObject);

function finish(request: Request, response: Response, extra: Record<string, string>): Response {
	const decorated = withHeaders(response, extra);
	// HEAD is answered by the GET handler; drop the body.
	if (request.method === "HEAD" && decorated.body) {
		decorated.body.cancel().catch(() => {});
		return new Response(null, { status: decorated.status, headers: decorated.headers });
	}
	return decorated;
}

async function handlePublic(base: BaseContext): Promise<Response> {
	const { request, url } = base;
	if (request.method === "OPTIONS") {
		return new Response(null, { status: 204, headers: { ...PUBLIC_CORS, "access-control-allow-methods": "GET, HEAD, OPTIONS", "access-control-max-age": "86400" } });
	}
	const match = publicRoutes.match(request.method, url.pathname);
	if (match === null) throw new HttpError(404, "not_found", "Not found");
	if ("methodNotAllowed" in match) throw new HttpError(405, "method_not_allowed", "Method not allowed", undefined, { allow: "GET, HEAD, OPTIONS" });
	if (match.route.auth) throw new HttpError(500, "internal_error", "Misconfigured route");
	return match.route.handler({ ...base, params: match.params });
}

async function handleApi(base: BaseContext): Promise<Response> {
	const { request, env, url } = base;

	const authRoute = await handleAuthRoute({ request, env, url });
	if (authRoute) return authRoute;

	const match = api.match(request.method, url.pathname);
	if (match === null) throw new HttpError(404, "not_found", "Not found");
	if ("methodNotAllowed" in match) {
		throw new HttpError(405, "method_not_allowed", "Method not allowed", undefined, { allow: match.methodNotAllowed.join(", ") });
	}
	const { route, params } = match;
	if (!route.auth) return route.handler({ ...base, params });

	const session = await authenticate(request, env);
	if (!session) {
		throw new HttpError(401, "unauthorized", "A valid session is required", undefined, { "www-authenticate": 'Bearer realm="arcadia"' });
	}
	const context: AuthedContext = { ...base, params, session };

	// Hard per-account rate limit, decided by the account's Durable Object.
	const rate = await accountStub(context).hit(route.cost);
	if (!rate.allowed) {
		throw new HttpError(
			429,
			"rate_limited",
			"Too many requests for this account",
			{ retryAfterSeconds: rate.retryAfterSeconds },
			{ "retry-after": String(rate.retryAfterSeconds) },
		);
	}
	return route.handler(context);
}

export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		const requestId = request.headers.get("cf-ray") ?? crypto.randomUUID();
		const extra: Record<string, string> = { "x-request-id": requestId };
		try {
			if (request.url.length > MAX_URL_CHARS) throw new HttpError(414, "uri_too_long", "URL too long");
			const url = new URL(request.url);
			const base: BaseContext = { request, env, ctx, url, params: {}, limits: getLimits(env), requestId };

			if (!url.pathname.startsWith("/api/")) {
				Object.assign(extra, PUBLIC_CORS);
				return finish(request, await handlePublic(base), extra);
			}

			// CORS allow-list. Browsers attach Origin to cross-origin requests and to WebSocket
			// handshakes (which CORS does not cover), so one check here protects both.
			const origin = request.headers.get("origin");
			if (origin !== null) {
				const allowed = origin === url.origin || originAllowed(origin, list(env.CORS_ORIGINS));
				if (!allowed) throw new HttpError(403, "origin_not_allowed", "This origin may not call the API");
				Object.assign(extra, corsHeaders(origin));
				if (request.method === "OPTIONS") return withHeaders(preflightResponse(origin), { "x-request-id": requestId });
			} else if (request.method === "OPTIONS") {
				return new Response(null, { status: 204, headers: { allow: "GET, POST, PATCH, DELETE, OPTIONS" } });
			}
			return finish(request, await handleApi(base), extra);
		} catch (error) {
			if (error instanceof HttpError) return withHeaders(errorResponse(error), extra);
			console.error(JSON.stringify({ msg: "unhandled error", requestId, error: error instanceof Error ? (error.stack ?? error.message) : String(error) }));
			return withHeaders(errorResponse(new HttpError(500, "internal_error", "Internal error", { requestId })), extra);
		}
	},
} satisfies ExportedHandler<Env>;
