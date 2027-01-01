/** Provider registry and the one function route handlers use: `authenticate`. */

import { devProvider } from "./dev";
import { verifySession } from "./session";
import type { AuthProvider, AuthRouteInput, Session } from "./types";

export type { Account, AuthProvider, Session } from "./types";

/** Add passkey / OAuth providers here. Order only matters for route matching. */
const providers: AuthProvider[] = [devProvider];

/** WebSocket subprotocols: browsers cannot set an Authorization header on a socket. */
export const WS_PROTOCOL = "arcadia.v1";
export const WS_AUTH_PREFIX = "arcadia.auth.";

/** Lets each provider answer its own routes (login, callbacks, ...). */
export async function handleAuthRoute(input: AuthRouteInput): Promise<Response | null> {
	for (const provider of providers) {
		const response = await provider.handle(input);
		if (response) return response;
	}
	return null;
}

export function enabledProviders(input: AuthRouteInput): string[] {
	return providers.filter((provider) => provider.enabled(input)).map((provider) => provider.id);
}

function bearerToken(request: Request): string | null {
	const header = request.headers.get("authorization");
	if (header) {
		const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
		return match ? (match[1] as string) : null;
	}
	// A browser WebSocket sends the token as a subprotocol: new WebSocket(url, ["arcadia.v1", "arcadia.auth.<token>"]).
	// That keeps it out of the URL, where it would end up in logs and history.
	if ((request.headers.get("upgrade") ?? "").toLowerCase() === "websocket") {
		for (const protocol of (request.headers.get("sec-websocket-protocol") ?? "").split(",")) {
			const value = protocol.trim();
			if (value.startsWith(WS_AUTH_PREFIX)) return value.slice(WS_AUTH_PREFIX.length);
		}
	}
	return null;
}

/** Resolves the caller's session, or null when the request carries no valid one. */
export async function authenticate(request: Request, env: Env): Promise<Session | null> {
	const token = bearerToken(request);
	return token ? verifySession(env, token) : null;
}
