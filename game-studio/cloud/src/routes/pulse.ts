/**
 * Pulse Studio proxy. pulse.ruv.io exposes a small public MCP endpoint (JSON-RPC over
 * HTTP POST) with two read-only tools and sends no CORS headers, so a browser cannot
 * call it directly. These routes call it from the Worker instead.
 *
 * Nothing about the caller is sent upstream: no Authorization header, no cookies, no
 * account id. The request is built from scratch and contains only the tool arguments.
 */

import { badRequest, HttpError, json, readJsonObject } from "../http";
import type { AuthedContext } from "../router";

const PROVIDERS = ["all", "pulse", "bitmidi", "midisss"];
const PLAN_MODES = ["local", "split", "cloud", "lab"];
const MAX_UPSTREAM_BYTES = 1024 * 1024;
const CACHE_PREFIX = "pulse:v1:search:";

interface JsonRpcResponse {
	result?: { content?: { type?: string; text?: string }[]; structuredContent?: unknown; isError?: boolean };
	error?: { code?: number; message?: string };
}

/** Parses a JSON-RPC reply that arrives either as plain JSON or as a one-event SSE stream. */
function parseRpc(text: string, contentType: string): JsonRpcResponse {
	if (contentType.includes("text/event-stream")) {
		const data = text
			.split(/\r?\n/)
			.filter((line) => line.startsWith("data:"))
			.map((line) => line.slice(5).trimStart())
			.join("\n");
		return JSON.parse(data) as JsonRpcResponse;
	}
	return JSON.parse(text) as JsonRpcResponse;
}

/** Calls one tool on the Pulse MCP endpoint and returns its result. */
async function callTool(c: AuthedContext, name: string, args: Record<string, unknown>): Promise<{ result: NonNullable<JsonRpcResponse["result"]>; data: unknown }> {
	if (!c.env.PULSE_MCP_URL) throw new HttpError(503, "pulse_not_configured", "The Pulse proxy is not configured on this deployment");
	const abort = new AbortController();
	const timer = setTimeout(() => abort.abort(), c.limits.upstreamTimeoutMs);
	let response: Response;
	let text: string;
	try {
		response = await fetch(c.env.PULSE_MCP_URL, {
			method: "POST",
			headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
			body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
			signal: abort.signal,
			// A redirect is treated as a failure rather than followed to wherever it points.
			redirect: "manual",
		});
		const declared = Number(response.headers.get("content-length") ?? 0);
		if (declared > MAX_UPSTREAM_BYTES) throw new Error("response too large");
		text = await response.text();
	} catch {
		throw new HttpError(502, "pulse_unreachable", "Pulse Studio could not be reached");
	} finally {
		clearTimeout(timer);
	}
	if (!response.ok) throw new HttpError(502, "pulse_error", `Pulse Studio answered ${response.status}`, { upstreamStatus: response.status });
	if (text.length > MAX_UPSTREAM_BYTES) throw new HttpError(502, "pulse_error", "Pulse Studio sent an oversized answer");

	let rpc: JsonRpcResponse;
	try {
		rpc = parseRpc(text, response.headers.get("content-type") ?? "");
	} catch {
		throw new HttpError(502, "pulse_error", "Pulse Studio sent an answer that is not JSON-RPC");
	}
	if (rpc.error || !rpc.result) {
		throw new HttpError(502, "pulse_error", typeof rpc.error?.message === "string" ? rpc.error.message.slice(0, 300) : "Pulse Studio returned an error");
	}
	if (rpc.result.isError) {
		const message = rpc.result.content?.find((block) => block?.type === "text")?.text;
		throw new HttpError(502, "pulse_tool_error", typeof message === "string" ? message.slice(0, 300) : "The Pulse tool reported an error");
	}

	// Convenience: tools usually answer with structured content or JSON inside a text block.
	let data: unknown = rpc.result.structuredContent ?? null;
	if (data === null) {
		const first = rpc.result.content?.find((block) => block?.type === "text" && typeof block.text === "string")?.text;
		if (first !== undefined) {
			try {
				data = JSON.parse(first);
			} catch {
				data = first;
			}
		}
	}
	return { result: rpc.result, data };
}

async function sha256Hex(text: string): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** GET /api/pulse/search?q=&provider=&limit= : `pulse_search_songs`, cached in KV. */
export async function pulseSearch(c: AuthedContext): Promise<Response> {
	const query = (c.url.searchParams.get("q") ?? "").trim().replace(/\s+/g, " ");
	// (120 is the directory's own limit on a query: its tool's input schema, read 2026-12-27)
	if (query.length === 0 || query.length > 120) throw badRequest("invalid_parameter", '"q" must be 1 to 120 characters');
	const provider = c.url.searchParams.get("provider") ?? "all";
	if (!PROVIDERS.includes(provider)) throw badRequest("invalid_parameter", `"provider" must be one of ${PROVIDERS.join(", ")}`);
	const limitRaw = c.url.searchParams.get("limit") ?? "12";
	if (!/^\d{1,3}$/.test(limitRaw) || Number(limitRaw) < 1 || Number(limitRaw) > 50) throw badRequest("invalid_parameter", '"limit" must be 1 to 50');
	const args = { query, provider, limit: Number(limitRaw) };

	// The cache is shared by all accounts: the key is the search itself, the value is public catalogue data.
	const cacheKey = CACHE_PREFIX + (await sha256Hex(JSON.stringify([query.toLowerCase(), provider, args.limit])));
	const cached = await c.env.CACHE.get(cacheKey);
	if (cached !== null) {
		return new Response(cached, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-arcadia-cache": "HIT" } });
	}
	const { result, data } = await callTool(c, "pulse_search_songs", args);
	const body = JSON.stringify({ tool: "pulse_search_songs", arguments: args, data, result });
	const ttl = Math.max(60, Math.floor(c.limits.pulseCacheTtlSeconds));
	c.ctx.waitUntil(c.env.CACHE.put(cacheKey, body, { expirationTtl: ttl }).catch(() => {}));
	return new Response(body, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-arcadia-cache": "MISS" } });
}

/** POST /api/pulse/plan {mode, ...} : `pulse_lyria_plan`, which only prepares a review link. */
export async function pulsePlan(c: AuthedContext): Promise<Response> {
	const body = await readJsonObject(c.request, 16 * 1024);
	if (typeof body.mode !== "string" || !PLAN_MODES.includes(body.mode)) {
		throw badRequest("invalid_field", `"mode" must be one of ${PLAN_MODES.join(", ")}`, { field: "mode" });
	}
	const keys = Object.keys(body);
	if (keys.length > 24) throw badRequest("invalid_field", "Too many fields");
	const args: Record<string, unknown> = {};
	for (const key of keys) {
		const value = body[key];
		// (700 is Pulse's own limit on a prompt; no other field of its tool is free text)
		const scalar = typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value)) || (typeof value === "string" && value.length <= 700);
		if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(key) || !scalar) {
			throw badRequest("invalid_field", `"${key.slice(0, 40)}" must be a short string, a number or a boolean`, { field: key.slice(0, 40) });
		}
		args[key] = value;
	}
	const { result, data } = await callTool(c, "pulse_lyria_plan", args);
	return json({ tool: "pulse_lyria_plan", arguments: args, data, result });
}
