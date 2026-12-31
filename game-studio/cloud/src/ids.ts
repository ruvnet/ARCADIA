/**
 * Every Durable Object name and R2 key in the system is built here, and every one
 * that holds tenant data starts with an account id. Authenticated handlers pass the
 * session's account id into these functions and nothing else, so a bug elsewhere
 * cannot turn into a cross-tenant read: the other tenant's name or key is never built.
 *
 * The one deliberate exception is the public play route, which serves a published
 * project's snapshot and assets using the account and project ids that the owner's
 * own publish request stored in the KV route.
 */

import { badRequest } from "./http";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/;
const ROOM = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const CLIENT = /^[A-Za-z0-9_-]{1,64}$/;

const RESERVED_SLUGS = new Set(["api", "play", "catalog", "assets", "admin", "www", "app", "studio", "static", "cdn-cgi", "login"]);

export function isUuid(value: string): boolean {
	return UUID.test(value);
}

export function requireUuid(value: string | undefined, what: string): string {
	if (!value || !UUID.test(value)) throw badRequest("invalid_id", `Invalid ${what} id`);
	return value;
}

export function isValidSlug(value: string): boolean {
	return SLUG.test(value) && !RESERVED_SLUGS.has(value) && !value.includes("--");
}

export function isValidRoom(value: string): boolean {
	return ROOM.test(value);
}

export function isValidClientId(value: string): boolean {
	return CLIENT.test(value);
}

/** Latin letters that Unicode does not decompose into a base letter plus an accent. */
const LATIN_FOLD: Record<string, string> = { đ: "d", ð: "d", ø: "o", ł: "l", ß: "ss", æ: "ae", œ: "oe", þ: "th", ı: "i" };

/** Turns free text into a slug stem (may be empty). */
export function slugify(text: string): string {
	return text
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/[đðøłßæœþı]/g, (letter) => LATIN_FOLD[letter] ?? letter)
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 40)
		.replace(/-+$/g, "");
}

export function randomToken(bytes = 4): string {
	const buffer = crypto.getRandomValues(new Uint8Array(bytes));
	return Array.from(buffer, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Keeps the base name of an uploaded file and strips anything unusual from it. */
export function sanitizeFileName(input: string): string {
	const base = input.split(/[\\/]/).pop() ?? "";
	const cleaned = base
		.normalize("NFKC")
		.replace(/[^\p{L}\p{N}._ ()-]+/gu, "_")
		.replace(/^\.+/, "")
		.trim()
		.slice(0, 120);
	return cleaned.length > 0 ? cleaned : "file";
}

// --- Durable Object names ---------------------------------------------------

export const accountDoName = (accountId: string) => `account:${accountId}`;
export const projectDoName = (accountId: string, projectId: string) => `account:${accountId}:project:${projectId}`;
/** Rooms are the one shared namespace: players from different accounts meet in them. */
export const roomDoName = (room: string) => `room:${room}`;

// --- R2 keys ----------------------------------------------------------------

export const projectPrefix = (accountId: string, projectId: string) => `accounts/${accountId}/projects/${projectId}/`;
export const assetKey = (accountId: string, projectId: string, assetId: string) =>
	`${projectPrefix(accountId, projectId)}assets/${assetId}`;
export const publishedPrefix = (accountId: string, projectId: string) => `${projectPrefix(accountId, projectId)}published/`;
export const publishedKey = (accountId: string, projectId: string, version: number) =>
	`${publishedPrefix(accountId, projectId)}v${version}.json`;
export const CATALOG_PREFIX = "catalog/";

// --- KV keys ----------------------------------------------------------------

export const routeKey = (slug: string) => `route:${slug}`;
