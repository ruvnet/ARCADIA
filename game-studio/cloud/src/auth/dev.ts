/**
 * Dev-mode identity provider: POST /api/dev/login {name} returns a session for the
 * account of that name, creating it on first use. There is no password. It exists so
 * the studio can be developed and tested before a real provider is chosen.
 *
 * Two independent conditions must both hold, so one mistake cannot expose it:
 *   - the DEV_AUTH binding is exactly "true" (cloudflare.config.ts sets that only in
 *     the development and test modes), and
 *   - the request arrived on a local hostname. A deployed Worker is always reached
 *     through a public hostname, so this can never be true in production.
 */

import { getLimits } from "../config";
import { HttpError, json, readJsonObject, requiredString } from "../http";
import { findOrCreateAccount } from "./accounts";
import { issueSession } from "./session";
import type { AuthProvider, AuthRouteInput } from "./types";

const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,63}$/u;

/** Loopback, private-network and reserved test names: never a public production hostname. */
export function isLocalHostname(hostname: string): boolean {
	const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
	if (host === "localhost" || host === "::1") return true;
	if (/\.(localhost|test|local)$/.test(host)) return true;
	const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
	if (!v4) return false;
	const [a, b] = [Number(v4[1]), Number(v4[2])];
	return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

export const devProvider: AuthProvider = {
	id: "dev",

	enabled({ env, url }: AuthRouteInput): boolean {
		return env.DEV_AUTH === "true" && isLocalHostname(url.hostname);
	},

	async handle(input: AuthRouteInput): Promise<Response | null> {
		const { request, env, url } = input;
		if (url.pathname !== "/api/dev/login") return null;
		// When switched off the route does not exist at all.
		if (!this.enabled(input)) throw new HttpError(404, "not_found", "Not found");
		if (request.method !== "POST") throw new HttpError(405, "method_not_allowed", "Use POST", undefined, { allow: "POST" });

		const body = await readJsonObject(request, getLimits(env).maxJsonBytes);
		const name = requiredString(body.name, "name", 64).normalize("NFKC");
		if (!NAME.test(name)) {
			throw new HttpError(400, "invalid_field", '"name" may contain letters, digits, spaces and . _ -', { field: "name" });
		}
		const account = await findOrCreateAccount(env, "dev", name.toLowerCase(), name);
		const { token, session } = await issueSession(env, account, "dev");
		return json({ token, expiresAt: session.expiresAt, account });
	},
};
