/**
 * Stateless sessions: a compact JWT signed with HMAC-SHA256 (`SESSION_SECRET`).
 * Verification costs one HMAC and no storage read, which matters because it runs
 * on every request. The trade-off is that a token cannot be revoked before it
 * expires; a provider that needs revocation can swap this module for a
 * database-backed lookup without changing its callers.
 */

import { getLimits, SERVICE } from "../config";
import { HttpError } from "../http";
import { isUuid } from "../ids";
import type { Account, Session } from "./types";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const HEADER = base64url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
const MAX_TOKEN_CHARS = 2048;

const keys = new Map<string, Promise<CryptoKey>>();

function base64url(bytes: Uint8Array): string {
	let binary = "";
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64url(text: string): Uint8Array | null {
	if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
	try {
		const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
		const bytes = new Uint8Array(binary.length);
		for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
		return bytes;
	} catch {
		return null;
	}
}

function signingKey(env: Env): Promise<CryptoKey> {
	const secret = env.SESSION_SECRET;
	if (typeof secret !== "string" || secret.length < 32) {
		// Fail closed: never fall back to a built-in key.
		throw new HttpError(500, "server_misconfigured", "SESSION_SECRET is not set or is shorter than 32 characters");
	}
	let key = keys.get(secret);
	if (!key) {
		key = crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
		keys.set(secret, key);
	}
	return key;
}

/** Signs a session token for an account that a provider has just authenticated. */
export async function issueSession(env: Env, account: Account, provider: string, nowMs = Date.now()): Promise<{ token: string; session: Session }> {
	const issuedAt = Math.floor(nowMs / 1000);
	const expiresAt = issuedAt + getLimits(env).sessionTtlSeconds;
	const payload = base64url(
		encoder.encode(JSON.stringify({ iss: SERVICE, sub: account.id, name: account.name, prv: provider, iat: issuedAt, exp: expiresAt })),
	);
	const data = `${HEADER}.${payload}`;
	const signature = await crypto.subtle.sign("HMAC", await signingKey(env), encoder.encode(data));
	return {
		token: `${data}.${base64url(new Uint8Array(signature))}`,
		session: { accountId: account.id, name: account.name, provider, expiresAt },
	};
}

/** Returns the session for a valid, unexpired token, otherwise null. */
export async function verifySession(env: Env, token: string, nowMs = Date.now()): Promise<Session | null> {
	if (token.length === 0 || token.length > MAX_TOKEN_CHARS) return null;
	const parts = token.split(".");
	if (parts.length !== 3) return null;
	const [header, payload, signature] = parts as [string, string, string];
	// Only the one algorithm this service issues is accepted ("alg: none" and friends are not).
	if (header !== HEADER) return null;
	const signatureBytes = fromBase64url(signature);
	if (!signatureBytes) return null;
	const valid = await crypto.subtle.verify("HMAC", await signingKey(env), signatureBytes, encoder.encode(`${header}.${payload}`));
	if (!valid) return null;

	const payloadBytes = fromBase64url(payload);
	if (!payloadBytes) return null;
	let claims: Record<string, unknown>;
	try {
		claims = JSON.parse(decoder.decode(payloadBytes));
	} catch {
		return null;
	}
	if (claims.iss !== SERVICE) return null;
	if (typeof claims.exp !== "number" || claims.exp * 1000 <= nowMs) return null;
	if (typeof claims.sub !== "string" || !isUuid(claims.sub)) return null;
	if (typeof claims.name !== "string" || typeof claims.prv !== "string") return null;
	return { accountId: claims.sub, name: claims.name, provider: claims.prv, expiresAt: claims.exp };
}
