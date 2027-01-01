/** HTTP helpers: error type, JSON responses, size-capped body readers, CORS. */

export class HttpError extends Error {
	readonly status: number;
	readonly code: string;
	readonly details: Record<string, unknown> | undefined;
	readonly headers: Record<string, string> | undefined;

	constructor(status: number, code: string, message: string, details?: Record<string, unknown>, headers?: Record<string, string>) {
		super(message);
		this.name = "HttpError";
		this.status = status;
		this.code = code;
		this.details = details;
		this.headers = headers;
	}
}

const JSON_HEADERS = {
	"content-type": "application/json; charset=utf-8",
	// API responses carry tenant data: never let a shared cache keep them.
	"cache-control": "no-store",
	"x-content-type-options": "nosniff",
};

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
	return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...headers } });
}

/** Sends a body that is already JSON text (used to pass large documents through unparsed). */
export function rawJson(body: string, status = 200, headers: Record<string, string> = {}): Response {
	return new Response(body, { status, headers: { ...JSON_HEADERS, ...headers } });
}

export function errorResponse(error: HttpError): Response {
	return json({ error: { code: error.code, message: error.message, ...(error.details ?? {}) } }, error.status, error.headers ?? {});
}

export const notFound = (what = "not_found", message = "Not found") => new HttpError(404, what, message);
export const badRequest = (code: string, message: string, details?: Record<string, unknown>) => new HttpError(400, code, message, details);

/**
 * Reads at most `maxBytes` of the request body. Rejects early on a declared
 * Content-Length that is too large and also counts bytes while reading, because
 * a chunked body declares no length at all.
 */
export async function readBody(request: Request, maxBytes: number): Promise<Uint8Array> {
	const declared = request.headers.get("content-length");
	if (declared !== null && Number(declared) > maxBytes) {
		throw new HttpError(413, "body_too_large", `Request body is larger than ${maxBytes} bytes`, { maxBytes });
	}
	if (!request.body) return new Uint8Array(0);
	const reader = request.body.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.byteLength;
		if (total > maxBytes) {
			await reader.cancel("body too large").catch(() => {});
			throw new HttpError(413, "body_too_large", `Request body is larger than ${maxBytes} bytes`, { maxBytes });
		}
		chunks.push(value);
	}
	if (chunks.length === 1) return chunks[0] as Uint8Array;
	const out = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		out.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return out;
}

/** Reads and parses a JSON body of at most `maxBytes`; the result must be a JSON object. */
export async function readJsonObject(request: Request, maxBytes: number): Promise<Record<string, unknown>> {
	const type = (request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
	if (type !== "application/json") {
		throw new HttpError(415, "unsupported_media_type", "Send JSON with Content-Type: application/json");
	}
	const bytes = await readBody(request, maxBytes);
	let parsed: unknown;
	try {
		parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
	} catch {
		throw badRequest("invalid_json", "Request body is not valid JSON");
	}
	if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
		throw badRequest("invalid_json", "Request body must be a JSON object");
	}
	return parsed as Record<string, unknown>;
}

/** Deepest nesting accepted in a world or in the values of a patch. */
export const MAX_JSON_DEPTH = 128;

/**
 * True when `value` nests objects and arrays no deeper than `max`. JSON.parse copes
 * with far deeper input than JSON.stringify can write back, so without this check a
 * client could store a document that the server can later no longer serialize.
 */
export function withinDepth(value: unknown, max: number = MAX_JSON_DEPTH): boolean {
	if (typeof value !== "object" || value === null) return true;
	if (max <= 0) return false;
	for (const child of Array.isArray(value) ? value : Object.values(value)) {
		if (typeof child === "object" && child !== null && !withinDepth(child, max - 1)) return false;
	}
	return true;
}

export function optionalString(value: unknown, field: string, max: number, min = 0): string | undefined {
	if (value === undefined || value === null) return undefined;
	if (typeof value !== "string") throw badRequest("invalid_field", `"${field}" must be a string`, { field });
	const trimmed = value.trim();
	if (trimmed.length < min || trimmed.length > max) {
		throw badRequest("invalid_field", `"${field}" must be ${min} to ${max} characters`, { field });
	}
	return trimmed;
}

export function requiredString(value: unknown, field: string, max: number, min = 1): string {
	const out = optionalString(value, field, max, min);
	if (out === undefined) throw badRequest("missing_field", `"${field}" is required`, { field });
	return out;
}

// ---------------------------------------------------------------------------
// CORS
// ---------------------------------------------------------------------------

/**
 * Matches an `Origin` header against allow-list entries. An entry is an exact
 * origin (`https://studio.example.com`), may use `:*` for any port
 * (`http://localhost:*`) and may start its host with `*.` to cover subdomains at
 * any depth, but not the bare domain (`https://*.example.com`). There is no
 * "allow everything" entry.
 */
export function originAllowed(origin: string, patterns: string[]): boolean {
	let url: URL;
	try {
		url = new URL(origin);
	} catch {
		return false;
	}
	if (url.origin !== origin) return false;
	for (const pattern of patterns) {
		if (pattern === origin) return true;
		const match = /^(https?):\/\/([^/:]+)(?::(\*|\d+))?$/.exec(pattern);
		if (!match) continue;
		const [, scheme, host, port] = match as unknown as [string, string, string, string | undefined];
		if (url.protocol !== `${scheme}:`) continue;
		if (host.startsWith("*.")) {
			if (!url.hostname.endsWith(host.slice(1)) || url.hostname.length <= host.length - 1) continue;
		} else if (url.hostname !== host) {
			continue;
		}
		if (port === "*") return true;
		const fallback = scheme === "https" ? "443" : "80";
		if ((url.port || fallback) === (port ?? fallback)) return true;
	}
	return false;
}

const CORS_METHODS = "GET, POST, PATCH, PUT, DELETE, OPTIONS";
const CORS_HEADERS = "authorization, content-type, x-arcadia-client, if-none-match, range";
const CORS_EXPOSE = "etag, retry-after, x-request-id, x-arcadia-cache, x-arcadia-version, content-range, accept-ranges";

/** CORS headers for an allowed studio origin on the authenticated API. */
export function corsHeaders(origin: string): Record<string, string> {
	return {
		"access-control-allow-origin": origin,
		"access-control-expose-headers": CORS_EXPOSE,
		vary: "Origin",
	};
}

export function preflightResponse(origin: string): Response {
	return new Response(null, {
		status: 204,
		headers: {
			...corsHeaders(origin),
			"access-control-allow-methods": CORS_METHODS,
			"access-control-allow-headers": CORS_HEADERS,
			"access-control-max-age": "600",
		},
	});
}

/** CORS headers for public, credential-free reads (published games and the stock catalog). */
export const PUBLIC_CORS: Record<string, string> = {
	"access-control-allow-origin": "*",
	"access-control-expose-headers": CORS_EXPOSE,
};

/** Copies a response and adds headers. A 101 (WebSocket) response is returned untouched. */
export function withHeaders(response: Response, extra: Record<string, string>): Response {
	if (response.status === 101 || response.webSocket) return response;
	const headers = new Headers(response.headers);
	for (const [key, value] of Object.entries(extra)) {
		if (key === "vary" && headers.has("vary")) headers.append("vary", value);
		else headers.set(key, value);
	}
	return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
