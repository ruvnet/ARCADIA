#!/usr/bin/env node
/**
 * Mock upstreams for local development and tests. One small HTTP server that stands
 * in for the two outside services the Worker calls, so nothing here ever leaves the
 * machine:
 *
 *   POST /ai/v1/messages      an Anthropic Messages endpoint (JSON and SSE streaming)
 *   POST /pulse/api/mcp       the public Pulse Studio MCP endpoint (JSON-RPC)
 *   GET  /__mock/calls        what the mock received (tests assert on this)
 *   POST /__mock/reset        forget recorded calls
 *
 * The answers are synthetic. They follow the documented wire formats, not real data:
 * the two Pulse tools answer in the shapes the real endpoint gave on 2026-12-27 (see README).
 *
 * Test hooks, written inside the last user message of a chat request:
 *   [[mock:in=N]] [[mock:out=N]]   token counts to report
 *   [[mock:status=N]]              answer with this HTTP status and an error body
 *   [[mock:cut]]                   end a stream early, before the final usage event
 *
 * Usage: node scripts/mock-upstreams.mjs [--port 8799]
 */

import http from "node:http";
import { fileURLToPath } from "node:url";

const MAX_CALLS = 500;
const MAX_BODY = 4 * 1024 * 1024;

function readBody(req) {
	return new Promise((resolve, reject) => {
		const chunks = [];
		let total = 0;
		req.on("data", (chunk) => {
			total += chunk.length;
			if (total > MAX_BODY) {
				reject(new Error("body too large"));
				req.destroy();
				return;
			}
			chunks.push(chunk);
		});
		req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
		req.on("error", reject);
	});
}

function sendJson(res, status, body, headers = {}) {
	const text = JSON.stringify(body);
	res.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(text), ...headers });
	res.end(text);
}

function directive(text, name) {
	const match = new RegExp(`\\[\\[mock:${name}(?:=([^\\]]*))?\\]\\]`).exec(text);
	return match ? (match[1] ?? "") : undefined;
}

function lastUserText(messages) {
	for (let i = (messages?.length ?? 0) - 1; i >= 0; i--) {
		const message = messages[i];
		if (message?.role !== "user") continue;
		if (typeof message.content === "string") return message.content;
		if (Array.isArray(message.content)) {
			return message.content
				.filter((block) => block?.type === "text")
				.map((block) => block.text)
				.join(" ");
		}
	}
	return "";
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function handleAi(req, res, body) {
	if (!req.headers["x-api-key"] && !req.headers["cf-aig-authorization"]) {
		return sendJson(res, 401, { type: "error", error: { type: "authentication_error", message: "mock: no credentials" } });
	}
	const prompt = lastUserText(body.messages);
	const status = directive(prompt, "status");
	if (status !== undefined) {
		const code = Number(status) || 500;
		const type = code === 429 ? "rate_limit_error" : code === 400 ? "invalid_request_error" : "api_error";
		return sendJson(res, code, { type: "error", error: { type, message: `mock: forced status ${code}` } }, code === 429 ? { "retry-after": "7" } : {});
	}
	const inputTokens = Number(directive(prompt, "in") ?? Math.ceil(JSON.stringify(body.messages ?? []).length / 4));
	const outputTokens = Number(directive(prompt, "out") ?? 12);
	const reply = `Mock reply to: ${prompt.replace(/\[\[mock:[^\]]*\]\]/g, "").trim().slice(0, 80)}`;
	const model = typeof body.model === "string" ? body.model : "mock-claude";
	const id = `msg_mock_${Math.random().toString(36).slice(2, 10)}`;

	if (body.stream !== true) {
		return sendJson(res, 200, {
			id,
			type: "message",
			role: "assistant",
			model,
			content: [{ type: "text", text: reply }],
			stop_reason: "end_turn",
			stop_sequence: null,
			usage: { input_tokens: inputTokens, output_tokens: outputTokens },
		});
	}

	res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
	const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
	send("message_start", {
		type: "message_start",
		message: { id, type: "message", role: "assistant", model, content: [], stop_reason: null, usage: { input_tokens: inputTokens, output_tokens: 1 } },
	});
	send("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } });
	res.write(": keep-alive comment\n\n");
	const words = reply.split(/(?<= )/);
	for (let i = 0; i < words.length; i++) {
		send("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: words[i] } });
		if (i % 4 === 3) await sleep(2);
	}
	if (directive(prompt, "cut") !== undefined) {
		res.end();
		return;
	}
	send("content_block_stop", { type: "content_block_stop", index: 0 });
	send("message_delta", { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: outputTokens } });
	send("message_stop", { type: "message_stop" });
	res.end();
}

const PULSE_TOOLS = [
	{
		name: "pulse_search_songs",
		description: "Mock: search the song directory.",
		annotations: { readOnlyHint: true },
		inputSchema: { type: "object", properties: { query: { type: "string", maxLength: 120 }, provider: { type: "string", enum: ["all", "pulse", "bitmidi", "midisss"], default: "all" }, limit: { type: "integer", minimum: 1, maximum: 50, default: 12 } }, required: ["query"], additionalProperties: false },
	},
	{
		name: "pulse_lyria_plan",
		description: "Mock: prepare a review link. Spends nothing.",
		annotations: { readOnlyHint: true },
		inputSchema: { type: "object", properties: { mode: { type: "string", enum: ["local", "split", "cloud", "lab"] }, prompt: { type: "string", maxLength: 700 }, style: { type: "string" }, seconds: { type: "integer", minimum: 45, maximum: 300 } }, required: ["mode"] },
	},
];

function handlePulse(req, res, body) {
	const reply = (result) => ({ jsonrpc: "2.0", id: body.id ?? null, result });
	if (body.method === "initialize") {
		return sendJson(res, 200, reply({ protocolVersion: "2025-06-18", serverInfo: { name: "pulse-studio-mock", version: "0.0.0" }, capabilities: { tools: {}, resources: {} } }));
	}
	if (body.method === "tools/list") return sendJson(res, 200, reply({ tools: PULSE_TOOLS }));
	if (body.method !== "tools/call") {
		return sendJson(res, 200, { jsonrpc: "2.0", id: body.id ?? null, error: { code: -32601, message: "Method not found" } });
	}
	const name = body.params?.name;
	const args = body.params?.arguments ?? {};
	if (name === "pulse_search_songs") {
		const query = String(args.query ?? "");
		if (query.includes("upstream-error")) {
			return sendJson(res, 200, { jsonrpc: "2.0", id: body.id ?? null, error: { code: -32000, message: "mock: search backend unavailable" } });
		}
		if (query.includes("tool-error")) {
			return sendJson(res, 200, reply({ isError: true, content: [{ type: "text", text: "mock: the tool failed" }] }));
		}
		if (query.length > 120) {
			return sendJson(res, 200, { jsonrpc: "2.0", id: body.id ?? null, error: { code: -32602, message: "Invalid arguments for tool pulse_search_songs" } });
		}
		// The real directory answers { songs, warnings }. One of Pulse's own songs carries artist, genre,
		// bpm and bars and lives on pulse.ruv.io; one from an outside directory has a title, an address
		// there and a line saying its rights are unverified.
		const count = Math.min(Number(args.limit ?? 3) || 3, 3);
		const provider = args.provider && args.provider !== "all" ? String(args.provider) : "pulse";
		const songs = Array.from({ length: count }, (_, i) =>
			provider === "pulse"
				? {
						id: `pulse:mock-${i + 1}`,
						title: `Mock song ${i + 1} for "${query}"`,
						artist: "Mock",
						bpm: 100 + i * 12,
						bars: 16,
						genre: "Classical",
						provider: "pulse",
						url: `https://pulse.ruv.io/music.html?song=pulse%3Amock-${i + 1}&profile=hybrid`,
						rights: "Classic arrangement from the credited Pulse Songbook scores.",
					}
				: {
						id: `${provider}:${i + 1}`,
						title: `Mock song ${i + 1} for "${query}"`,
						provider,
						url: `https://${provider === "bitmidi" ? "bitmidi.com" : "midisss.com"}/mock-${i + 1}-mid`,
						rights: "Rights unverified. Check the composition and arrangement before sharing or commercial use.",
					},
		);
		const found = { songs, warnings: [] };
		const result = reply({ content: [{ type: "text", text: JSON.stringify(found) }], structuredContent: found });
		if (query.includes("sse-please")) {
			res.writeHead(200, { "content-type": "text/event-stream" });
			res.end(`event: message\ndata: ${JSON.stringify(result)}\n\n`);
			return;
		}
		return sendJson(res, 200, result);
	}
	if (name === "pulse_lyria_plan") {
		// As the real tool does: a link to Pulse with the direction in its fragment, and what it would cost
		// there. Nothing is generated by asking. (A style with "local" is refused: that belongs to Song Lab.)
		if (args.mode === "local" && args.style !== undefined) {
			return sendJson(res, 200, reply({ isError: true, content: [{ type: "text", text: "Choose Song Lab for local arrangement options." }] }));
		}
		const plan = {
			url: `https://pulse.ruv.io/pro.html?studio=1&copilot=1#pulse=${encodeURIComponent(JSON.stringify(args))}`,
			status: "Review in Pulse. Nothing generated or charged.",
			credits: args.mode === "cloud" ? 19 : 0,
		};
		return sendJson(res, 200, reply({ content: [{ type: "text", text: JSON.stringify(plan) }], structuredContent: plan }));
	}
	return sendJson(res, 200, { jsonrpc: "2.0", id: body.id ?? null, error: { code: -32602, message: `Unknown tool: ${name}` } });
}

/**
 * Starts the mock server. `port: 0` picks a free port.
 * @param {{ port?: number, host?: string }} [options]
 * @returns {Promise<{ origin: string, port: number, close: () => Promise<void> }>}
 */
export async function startMockUpstreams(options = {}) {
	const host = options.host ?? "127.0.0.1";
	/** @type {{ service: string, method: string, path: string, headers: Record<string, string | string[] | undefined>, body: unknown }[]} */
	let calls = [];

	const server = http.createServer(async (req, res) => {
		try {
			const url = new URL(req.url ?? "/", `http://${req.headers.host ?? host}`);
			if (url.pathname === "/__mock/calls" && req.method === "GET") {
				const contains = url.searchParams.get("contains");
				const service = url.searchParams.get("service");
				const selected = calls.filter((call) => (!service || call.service === service) && (!contains || JSON.stringify(call).includes(contains)));
				return sendJson(res, 200, { calls: selected });
			}
			if (url.pathname === "/__mock/reset" && req.method === "POST") {
				calls = [];
				return sendJson(res, 200, { ok: true });
			}

			const service = url.pathname === "/ai/v1/messages" ? "ai" : url.pathname === "/pulse/api/mcp" ? "pulse" : null;
			if (!service) return sendJson(res, 404, { error: "mock: unknown endpoint" });
			if (req.method !== "POST") return sendJson(res, 405, { error: "mock: POST only" }, { allow: "POST" });

			const text = await readBody(req);
			let body;
			try {
				body = JSON.parse(text);
			} catch {
				return sendJson(res, 400, { error: "mock: body is not JSON" });
			}
			calls.push({ service, method: req.method, path: url.pathname, headers: { ...req.headers }, body });
			if (calls.length > MAX_CALLS) calls = calls.slice(-MAX_CALLS);

			if (service === "ai") return await handleAi(req, res, body);
			return handlePulse(req, res, body);
		} catch (error) {
			if (!res.headersSent) sendJson(res, 500, { error: `mock: ${error instanceof Error ? error.message : String(error)}` });
			else res.end();
		}
	});

	await new Promise((resolve, reject) => {
		server.once("error", reject);
		server.listen(options.port ?? 0, host, () => resolve(undefined));
	});
	const address = server.address();
	const port = typeof address === "object" && address ? address.port : (options.port ?? 0);
	return {
		origin: `http://${host}:${port}`,
		port,
		close: () =>
			new Promise((resolve) => {
				server.closeAllConnections?.();
				server.close(() => resolve());
			}),
	};
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	const index = process.argv.indexOf("--port");
	const port = Number(index !== -1 ? process.argv[index + 1] : (process.env.ARCADIA_MOCK_PORT ?? 8799));
	const mock = await startMockUpstreams({ port });
	console.log(`mock upstreams listening on ${mock.origin} (AI: /ai/v1/messages, Pulse: /pulse/api/mcp)`);
	for (const signal of ["SIGINT", "SIGTERM"]) {
		process.on(signal, () => {
			mock.close().then(() => process.exit(0));
		});
	}
}
