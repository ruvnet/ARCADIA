/**
 * Chat proxy: forwards an Anthropic Messages request to an AI Gateway-style upstream
 * and streams the answer back.
 *
 * The browser never holds a model key. The upstream URL and credentials come from
 * bindings; the caller's own Authorization header is not forwarded.
 *
 * Budget: before the upstream call the account's Durable Object books an upper bound
 * for this request against the daily token budget and refuses if it does not fit.
 * After the answer the booking is replaced by the usage the upstream reported.
 */

import { list } from "../config";
import { badRequest, HttpError, json, rawJson, readBody } from "../http";
import { MessageStreamAccumulator, SseParser, usageFromAnthropic, type TokenUsage } from "../lib/sse";
import { accountStub, projectIdent, projectStub, type AuthedContext } from "../router";
import { intParam, requireProject } from "./shared";

/** Request fields passed to the model as they are. Anything else from the client is dropped. */
const PASS_THROUGH = ["system", "messages", "temperature", "top_p", "top_k", "stop_sequences", "tools", "tool_choice", "thinking"] as const;
const MAX_MESSAGES = 200;
const MAX_LOG_CHARS = 32_768;
const MAX_UPSTREAM_JSON_BYTES = 8 * 1024 * 1024;

/** Budget allowance per inline image: an image's token cost depends on its pixels, not its bytes. */
const IMAGE_TOKEN_ALLOWANCE = 8000;

/**
 * Checks that message content only uses block types whose token cost this proxy can
 * bound before the call, and returns the extra allowance they need. Content the model
 * would fetch by itself (URLs, uploaded files, PDFs) is refused: its size is unknown
 * here, so it could not be held to the budget.
 */
function contentAllowance(content: unknown, depth = 0): number {
	if (typeof content === "string" || content === undefined || content === null) return 0;
	if (!Array.isArray(content) || depth > 2) throw badRequest("unsupported_content", "Message content must be a string or an array of content blocks");
	let extra = 0;
	for (const block of content as { type?: unknown; source?: { type?: unknown }; content?: unknown }[]) {
		switch (block?.type) {
			case "text":
			case "tool_use":
			case "thinking":
			case "redacted_thinking":
				break;
			case "image":
				if (block.source?.type !== "base64") throw badRequest("unsupported_content", "Images must be sent inline as base64");
				extra += IMAGE_TOKEN_ALLOWANCE;
				break;
			case "tool_result":
				extra += contentAllowance(block.content, depth + 1);
				break;
			default:
				throw badRequest("unsupported_content", `Content blocks of type ${JSON.stringify(block?.type ?? null)} are not accepted`);
		}
	}
	return extra;
}

/** Only tools the client itself executes are passed on; provider-run tools bill separately. */
function checkTools(tools: unknown): void {
	if (tools === undefined) return;
	if (!Array.isArray(tools) || tools.length > 64) throw badRequest("invalid_field", '"tools" must be an array of at most 64 tools', { field: "tools" });
	for (const tool of tools as { type?: unknown; name?: unknown; input_schema?: unknown }[]) {
		const custom = tool !== null && typeof tool === "object" && (tool.type === undefined || tool.type === "custom");
		if (!custom || typeof tool.name !== "string" || typeof tool.input_schema !== "object" || tool.input_schema === null) {
			throw badRequest("unsupported_tool", "Only client-side tools with a name and an input_schema are accepted");
		}
	}
}

function logText(value: unknown): string {
	const text = typeof value === "string" ? value : JSON.stringify(value ?? null);
	return text.length > MAX_LOG_CHARS ? `${text.slice(0, MAX_LOG_CHARS)}…` : text;
}

function lastUserContent(messages: unknown[]): unknown {
	for (let i = messages.length - 1; i >= 0; i--) {
		const message = messages[i] as { role?: unknown; content?: unknown } | null;
		if (message && message.role === "user") return message.content;
	}
	return null;
}

async function readLimited(response: Response, maxBytes: number): Promise<string> {
	const reader = response.body?.getReader();
	if (!reader) return "";
	const decoder = new TextDecoder();
	let text = "";
	let total = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.byteLength;
		if (total > maxBytes) {
			await reader.cancel().catch(() => {});
			break;
		}
		text += decoder.decode(value, { stream: true });
	}
	return text + decoder.decode();
}

/** Maps an upstream failure to a response that says what happened without leaking our credentials. */
async function upstreamFailure(upstream: Response): Promise<HttpError> {
	let message = `The model upstream answered ${upstream.status}`;
	let type: string | undefined;
	try {
		const parsed = JSON.parse(await readLimited(upstream, 16_384)) as { error?: { type?: unknown; message?: unknown } };
		if (typeof parsed.error?.type === "string") type = parsed.error.type;
		if (typeof parsed.error?.message === "string" && upstream.status !== 401 && upstream.status !== 403) message = parsed.error.message.slice(0, 500);
	} catch {}
	const details = { upstreamStatus: upstream.status, ...(type ? { upstreamType: type } : {}) };
	if (upstream.status === 429) {
		const retry = upstream.headers.get("retry-after");
		return new HttpError(429, "upstream_rate_limited", message, details, retry ? { "retry-after": retry } : undefined);
	}
	if (upstream.status === 400 || upstream.status === 413 || upstream.status === 422) return new HttpError(400, "upstream_rejected", message, details);
	if (upstream.status === 401 || upstream.status === 403) {
		return new HttpError(502, "upstream_auth_failed", "The model upstream rejected this service's credentials", details);
	}
	return new HttpError(502, "upstream_error", message, details);
}

/** POST /api/projects/:id/chat */
export async function chat(c: AuthedContext): Promise<Response> {
	const project = await requireProject(c);
	const { env, limits } = c;
	const hasCredential = Boolean(env.AI_PROVIDER_KEY) || Boolean(env.AI_GATEWAY_TOKEN);
	if (!env.AI_UPSTREAM_URL || !hasCredential) {
		throw new HttpError(503, "ai_not_configured", "Chat is not configured on this deployment (upstream URL or credentials missing)");
	}

	const type = (c.request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
	if (type !== "application/json") throw new HttpError(415, "unsupported_media_type", "Send JSON with Content-Type: application/json");
	const bytes = await readBody(c.request, limits.maxChatBytes);
	let body: Record<string, unknown>;
	try {
		body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
	} catch {
		throw badRequest("invalid_json", "Request body is not valid JSON");
	}
	if (typeof body !== "object" || body === null || Array.isArray(body)) throw badRequest("invalid_json", "Request body must be a JSON object");
	if (!Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
		throw badRequest("invalid_field", `"messages" must be an array of 1 to ${MAX_MESSAGES} messages`, { field: "messages" });
	}

	let allowance = 0;
	for (const message of body.messages as { role?: unknown; content?: unknown }[]) {
		if (message === null || typeof message !== "object" || (message.role !== "user" && message.role !== "assistant")) {
			throw badRequest("invalid_field", 'Each message needs a "role" of "user" or "assistant"', { field: "messages" });
		}
		allowance += contentAllowance(message.content);
	}
	if (typeof body.system !== "string") allowance += contentAllowance(body.system);
	checkTools(body.tools);

	const allowedModels = list(env.AI_ALLOWED_MODELS);
	if (env.AI_MODEL && !allowedModels.includes(env.AI_MODEL)) allowedModels.unshift(env.AI_MODEL);
	const model = typeof body.model === "string" && body.model.length > 0 ? body.model : env.AI_MODEL;
	if (!model) throw new HttpError(503, "ai_not_configured", "No default model is configured on this deployment");
	if (!allowedModels.includes(model)) throw badRequest("model_not_allowed", "This model is not enabled", { allowed: allowedModels });

	let maxTokens = Math.min(1024, limits.aiMaxOutputTokens);
	if (body.max_tokens !== undefined) {
		if (typeof body.max_tokens !== "number" || !Number.isInteger(body.max_tokens) || body.max_tokens < 1) {
			throw badRequest("invalid_field", '"max_tokens" must be a positive integer', { field: "max_tokens" });
		}
		maxTokens = Math.min(body.max_tokens, limits.aiMaxOutputTokens);
	}
	const stream = body.stream === true;

	const upstreamBody: Record<string, unknown> = { model, max_tokens: maxTokens, stream };
	for (const field of PASS_THROUGH) if (body[field] !== undefined) upstreamBody[field] = body[field];
	// An opaque id for the provider's abuse tooling; never a name or an email address.
	upstreamBody.metadata = { user_id: c.session.accountId };

	// Upper bound for this request: text never tokenizes to more tokens than it has bytes,
	// inline images get a fixed allowance, and the answer cannot exceed max_tokens.
	// The booking is replaced by the real usage after the call.
	const estimate = bytes.byteLength + allowance + maxTokens;
	const account = accountStub(c);
	const booking = await account.charge(estimate);
	if (!booking.ok) {
		throw new HttpError(
			429,
			"token_budget_exceeded",
			"This request does not fit in what is left of today's token budget",
			{ used: booking.used, limit: booking.limit, needed: estimate, resetAt: booking.resetAt },
			{ "retry-after": String(Math.max(1, Math.ceil((booking.resetAt - Date.now()) / 1000))) },
		);
	}

	const headers = new Headers({ "content-type": "application/json", "anthropic-version": "2023-06-01" });
	if (env.AI_PROVIDER_KEY) headers.set("x-api-key", env.AI_PROVIDER_KEY);
	if (env.AI_GATEWAY_TOKEN) headers.set("cf-aig-authorization", `Bearer ${env.AI_GATEWAY_TOKEN}`);
	// Set by the server, so gateway analytics and policies can be keyed by tenant.
	headers.set("cf-aig-metadata", JSON.stringify({ tenant_id: c.session.accountId, project_id: project.id }));

	let upstream: Response;
	// The timeout covers the wait for response headers only; a long stream is not cut off.
	const abort = new AbortController();
	const timer = setTimeout(() => abort.abort(), limits.upstreamTimeoutMs);
	try {
		upstream = await fetch(env.AI_UPSTREAM_URL, { method: "POST", headers, body: JSON.stringify(upstreamBody), signal: abort.signal, redirect: "manual" });
	} catch {
		await account.settle(booking.day, estimate, 0);
		throw new HttpError(502, "upstream_unreachable", "The model upstream could not be reached");
	} finally {
		clearTimeout(timer);
	}
	if (!upstream.ok) {
		await account.settle(booking.day, estimate, 0);
		throw await upstreamFailure(upstream);
	}

	const stub = projectStub(c, project.id);
	const ident = projectIdent(c, project.id);
	const finish = async (usage: TokenUsage | null, text: string, usedModel: string | undefined) => {
		// Unknown usage (the stream was cut) keeps the full booking: the budget errs on the safe side.
		if (usage) await account.settle(booking.day, estimate, usage.totalTokens);
		await stub.appendChat(ident, [
			{ role: "user", content: logText(lastUserContent(body.messages as unknown[])) },
			{ role: "assistant", content: logText(text), model: usedModel ?? model, tokensIn: usage?.inputTokens ?? null, tokensOut: usage?.outputTokens ?? null },
		]);
	};

	const responseHeaders = { "x-arcadia-budget-limit": String(booking.limit), "x-arcadia-model": model };
	if ((upstream.headers.get("content-type") ?? "").includes("text/event-stream") && upstream.body) {
		// One copy goes to the browser untouched, the other is read here for usage and the chat log.
		const [toClient, toMeter] = upstream.body.tee();
		c.ctx.waitUntil(
			(async () => {
				const accumulator = new MessageStreamAccumulator();
				const parser = new SseParser((event) => accumulator.handle(event));
				const decoder = new TextDecoder();
				try {
					const reader = toMeter.getReader();
					for (;;) {
						const { done, value } = await reader.read();
						if (done) break;
						parser.push(decoder.decode(value, { stream: true }));
					}
					parser.end();
				} catch {
					// Fall through with whatever was seen.
				}
				const known = accumulator.complete || (accumulator.error !== undefined && !accumulator.sawStart);
				await finish(known ? accumulator.tokenUsage : null, accumulator.text, accumulator.model);
			})().catch((error) => console.error(JSON.stringify({ msg: "chat settle failed", requestId: c.requestId, error: String(error) }))),
		);
		return new Response(toClient, {
			status: 200,
			headers: { ...responseHeaders, "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
		});
	}

	const text = await readLimited(upstream, MAX_UPSTREAM_JSON_BYTES);
	let usage: TokenUsage | null = null;
	let answer = "";
	let usedModel: string | undefined;
	try {
		const parsed = JSON.parse(text) as { usage?: Record<string, number>; model?: string; content?: { type?: string; text?: string }[] };
		usage = parsed.usage ? usageFromAnthropic(parsed.usage) : null;
		usedModel = typeof parsed.model === "string" ? parsed.model : undefined;
		answer = (parsed.content ?? [])
			.filter((block) => block?.type === "text" && typeof block.text === "string")
			.map((block) => block.text as string)
			.join("");
	} catch {}
	c.ctx.waitUntil(finish(usage, answer, usedModel).catch((error) => console.error(JSON.stringify({ msg: "chat settle failed", requestId: c.requestId, error: String(error) }))));
	return rawJson(text, 200, responseHeaders);
}

/** GET /api/projects/:id/chat?limit=&before= */
export async function chatLog(c: AuthedContext): Promise<Response> {
	const project = await requireProject(c);
	const limit = intParam(c.url.searchParams.get("limit"), 50, "limit");
	const beforeRaw = c.url.searchParams.get("before");
	const before = beforeRaw === null ? null : intParam(beforeRaw, 0, "before");
	return json({ messages: await projectStub(c, project.id).listChat(projectIdent(c, project.id), limit, before) });
}
