/** A very small method + path router, and the per-request context handed to handlers. */

import type { Session } from "./auth";
import type { Limits } from "./config";
import { accountDoName, projectDoName, roomDoName } from "./ids";

export interface BaseContext {
	request: Request;
	env: Env;
	ctx: ExecutionContext;
	url: URL;
	params: Record<string, string>;
	limits: Limits;
	requestId: string;
}

export interface AuthedContext extends BaseContext {
	session: Session;
}

export type PublicHandler = (c: BaseContext) => Promise<Response> | Response;
export type AuthedHandler = (c: AuthedContext) => Promise<Response> | Response;

export interface RouteOptions {
	/**
	 * Weight of one request against the account's rate limit. Cheap reads cost less
	 * than one, uploads and model calls cost more.
	 */
	cost?: number;
}

type Route =
	| { method: string; segments: string[]; auth: false; handler: PublicHandler }
	| { method: string; segments: string[]; auth: true; cost: number; handler: AuthedHandler };

export type Match = { route: Route; params: Record<string, string> } | { methodNotAllowed: string[] } | null;

export class Router {
	private routes: Route[] = [];

	/** Registers a route that needs a session. This is the default for everything under /api. */
	on(method: string, path: string, handler: AuthedHandler, options: RouteOptions = {}): this {
		this.routes.push({ method, segments: path.split("/").filter(Boolean), auth: true, cost: options.cost ?? 1, handler });
		return this;
	}

	/** Registers a route that is reachable without a session. Each use is a deliberate exception. */
	open(method: string, path: string, handler: PublicHandler): this {
		this.routes.push({ method, segments: path.split("/").filter(Boolean), auth: false, handler });
		return this;
	}

	match(method: string, pathname: string): Match {
		const wanted = method === "HEAD" ? "GET" : method;
		const parts = pathname.split("/").filter(Boolean);
		const allowed: string[] = [];
		for (const route of this.routes) {
			const params = matchSegments(route.segments, parts);
			if (!params) continue;
			if (route.method === wanted) return { route, params };
			allowed.push(route.method);
		}
		return allowed.length > 0 ? { methodNotAllowed: allowed } : null;
	}
}

function matchSegments(pattern: string[], parts: string[]): Record<string, string> | null {
	const params: Record<string, string> = {};
	for (let i = 0; i < pattern.length; i++) {
		const segment = pattern[i] as string;
		if (segment === "*") {
			if (i >= parts.length) return null;
			try {
				params.rest = parts.slice(i).map(decodeURIComponent).join("/");
			} catch {
				return null;
			}
			return params;
		}
		const part = parts[i];
		if (part === undefined) return null;
		if (segment[0] === ":") {
			try {
				params[segment.slice(1)] = decodeURIComponent(part);
			} catch {
				return null;
			}
		} else if (segment !== part) {
			return null;
		}
	}
	return pattern.length === parts.length ? params : null;
}

// --- Durable Object stubs ---------------------------------------------------
// The account id always comes from the verified session, never from the request.

export const accountStub = (c: AuthedContext) => c.ctx.exports.AccountDO.getByName(accountDoName(c.session.accountId));

export const projectStub = (c: AuthedContext, projectId: string) =>
	c.ctx.exports.ProjectDO.getByName(projectDoName(c.session.accountId, projectId));

export const roomStub = (c: BaseContext, room: string) => c.ctx.exports.RoomDO.getByName(roomDoName(room));

export const projectIdent = (c: AuthedContext, projectId: string) => ({ accountId: c.session.accountId, projectId });

export const actorOf = (c: AuthedContext) => {
	const clientId = c.request.headers.get("x-arcadia-client");
	return {
		accountId: c.session.accountId,
		name: c.session.name,
		...(clientId && /^[A-Za-z0-9_-]{1,64}$/.test(clientId) ? { clientId } : {}),
	};
};
