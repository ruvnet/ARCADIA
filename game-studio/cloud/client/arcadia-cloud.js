/**
 * Arcadia cloud: browser client SDK.
 *
 * A plain ES module with no dependencies and no build step:
 *
 *   import { ArcadiaCloud } from "./arcadia-cloud.js";
 *   const cloud = new ArcadiaCloud({ baseUrl: "https://api.example.com" });
 *   await cloud.devLogin("Ada");                       // local development only
 *   const project = await cloud.createProject({ name: "Yard", world: { entities: [] } });
 *   await cloud.patchWithRetry(project.id, (world) => [{ op: "add", path: "/entities/-", value: { id: "tree" } }]);
 *
 * The session token is sent in the Authorization header for HTTP and as a WebSocket
 * subprotocol for sockets (a browser cannot set headers on a WebSocket). It is never
 * put in a URL.
 *
 * Works in browsers and in Node 22+. `fetch` and the socket factory can be injected,
 * which is how the test-suite runs this file against the Worker.
 */

/** An error answer from the API. `code` is stable and meant for programs; `message` is for people. */
export class ArcadiaError extends Error {
	/**
	 * @param {number} status HTTP status
	 * @param {string} code machine-readable code, for example "version_conflict"
	 * @param {string} message
	 * @param {Record<string, unknown>} [details] other fields of the error object
	 * @param {number | null} [retryAfter] seconds from the Retry-After header, if any
	 */
	constructor(status, code, message, details = {}, retryAfter = null) {
		super(message);
		this.name = "ArcadiaError";
		this.status = status;
		this.code = code;
		this.details = details;
		this.retryAfter = retryAfter;
	}
}

const WS_PROTOCOL = "arcadia.v1";
const WS_AUTH_PREFIX = "arcadia.auth.";
/** Close codes after which reconnecting cannot help. */
const FINAL_CLOSE_CODES = new Set([1000, 4001, 4004]);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function randomId() {
	const bytes = crypto.getRandomValues(new Uint8Array(8));
	return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Opens a standard WebSocket and resolves once it is open. */
function standardSocket(url, protocols) {
	return new Promise((resolve, reject) => {
		const socket = new WebSocket(url, protocols);
		const fail = () => reject(new ArcadiaError(0, "socket_failed", "The WebSocket connection could not be opened"));
		socket.addEventListener("open", () => {
			socket.removeEventListener("error", fail);
			resolve(socket);
		});
		socket.addEventListener("error", fail, { once: true });
	});
}

/**
 * A socket that reconnects by itself with exponential backoff and jitter, answers
 * nothing by itself, and hands every JSON message to `onMessage`.
 */
class ReconnectingSocket {
	/**
	 * @param {() => Promise<any>} open opens a new, already open socket
	 * @param {{ onMessage: (message: any) => void, onStatus?: (status: string, info?: any) => void, pingMs?: number, maxDelayMs?: number }} options
	 */
	constructor(open, options) {
		this._open = open;
		this._options = options;
		this._socket = null;
		this._closed = false;
		this._attempt = 0;
		this._ping = null;
		this.status = "connecting";
		/** Resolves when the first connection is open (or rejects if it cannot be opened). */
		this.ready = this._connect(true);
	}

	_setStatus(status, info) {
		this.status = status;
		this._options.onStatus?.(status, info);
	}

	async _connect(first) {
		for (;;) {
			if (this._closed) return;
			try {
				const socket = await this._open();
				if (this._closed) {
					socket.close(1000, "closed");
					return;
				}
				this._attach(socket);
				return;
			} catch (error) {
				// The very first failure is reported to the caller; later ones are retried.
				if (first) {
					this._setStatus("closed", { error });
					this._closed = true;
					throw error;
				}
				await this._backoff();
			}
		}
	}

	async _backoff() {
		this._attempt += 1;
		const ceiling = Math.min(this._options.maxDelayMs ?? 15_000, 250 * 2 ** Math.min(this._attempt, 8));
		// Full jitter, so a crowd of clients dropped by one deploy does not come back in one wave.
		await sleep(ceiling / 2 + Math.random() * (ceiling / 2));
	}

	_attach(socket) {
		this._socket = socket;
		this._attempt = 0;
		this._setStatus("open");
		socket.addEventListener("message", (event) => {
			if (event.data === "pong") return;
			let message;
			try {
				message = JSON.parse(String(event.data));
			} catch {
				return;
			}
			this._options.onMessage(message);
		});
		socket.addEventListener("close", (event) => {
			if (this._socket !== socket) return;
			this._socket = null;
			clearInterval(this._ping);
			if (this._closed || FINAL_CLOSE_CODES.has(event.code)) {
				this._closed = true;
				this._setStatus("closed", { code: event.code, reason: event.reason });
				return;
			}
			this._setStatus("reconnecting", { code: event.code, reason: event.reason });
			this._backoff().then(() => this._connect(false).catch(() => {}));
		});
		// The server answers "ping" with "pong" without waking the Durable Object.
		const pingMs = this._options.pingMs ?? 30_000;
		if (pingMs > 0) {
			this._ping = setInterval(() => {
				try {
					socket.send("ping");
				} catch {}
			}, pingMs);
		}
	}

	/** Sends a JSON message. Returns false when the socket is not open right now. */
	send(message) {
		if (!this._socket) return false;
		try {
			this._socket.send(JSON.stringify(message));
			return true;
		} catch {
			return false;
		}
	}

	close(code = 1000, reason = "closed by client") {
		this._closed = true;
		clearInterval(this._ping);
		const socket = this._socket;
		this._socket = null;
		try {
			socket?.close(code, reason);
		} catch {}
		this._setStatus("closed", { code, reason });
	}
}

export class ArcadiaCloud {
	/**
	 * @param {object} [options]
	 * @param {string} [options.baseUrl] origin of the API, for example "https://api.example.com". Empty = same origin.
	 * @param {string | null} [options.token] an existing session token
	 * @param {typeof fetch} [options.fetch] fetch implementation (defaults to the global one)
	 * @param {(url: string, protocols: string[]) => Promise<any>} [options.socketFactory] resolves to an OPEN WebSocket-like object
	 * @param {string} [options.clientId] identifies this tab to co-editors; patches it sends carry it
	 */
	constructor(options = {}) {
		this.baseUrl = (options.baseUrl ?? "").replace(/\/+$/, "");
		this.token = options.token ?? null;
		this.clientId = options.clientId ?? randomId();
		this._fetch = options.fetch ?? ((input, init) => fetch(input, init));
		this._socketFactory = options.socketFactory ?? standardSocket;
	}

	setToken(token) {
		this.token = token;
	}

	// --- plumbing -------------------------------------------------------------

	_url(path, query) {
		let url = `${this.baseUrl}${path}`;
		if (query) {
			const params = new URLSearchParams();
			for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== null) params.set(key, String(value));
			const text = params.toString();
			if (text) url += `?${text}`;
		}
		return url;
	}

	/**
	 * Sends a request and returns the raw Response. Throws ArcadiaError for any non-2xx answer.
	 * @param {string} path
	 * @param {{ method?: string, query?: Record<string, unknown>, json?: unknown, body?: any, headers?: Record<string, string>, auth?: boolean, signal?: AbortSignal }} [options]
	 * @returns {Promise<Response>}
	 */
	async request(path, options = {}) {
		const headers = { ...(options.headers ?? {}) };
		if (options.auth !== false) {
			if (!this.token) throw new ArcadiaError(401, "not_signed_in", "No session token is set");
			headers.authorization = `Bearer ${this.token}`;
			// Lets co-editors tell this tab's patches from others. Left off public requests so
			// that reading a published game from another origin stays a simple CORS request.
			headers["x-arcadia-client"] = this.clientId;
		}
		let body = options.body;
		if (options.json !== undefined) {
			headers["content-type"] = "application/json";
			body = JSON.stringify(options.json);
		}
		const response = await this._fetch(this._url(path, options.query), {
			method: options.method ?? (body === undefined ? "GET" : "POST"),
			headers,
			body,
			signal: options.signal,
		});
		if (response.ok || response.status === 304) return response;

		let code = "http_error";
		let message = `Request failed with status ${response.status}`;
		let details = {};
		try {
			const parsed = await response.json();
			if (parsed && typeof parsed.error === "object" && parsed.error !== null) {
				const { code: errorCode, message: errorMessage, ...rest } = parsed.error;
				if (typeof errorCode === "string") code = errorCode;
				if (typeof errorMessage === "string") message = errorMessage;
				details = rest;
			}
		} catch {}
		const retry = Number(response.headers.get("retry-after"));
		throw new ArcadiaError(response.status, code, message, details, Number.isFinite(retry) && retry > 0 ? retry : null);
	}

	async _json(path, options) {
		const response = await this.request(path, options);
		return response.status === 204 ? null : response.json();
	}

	// --- session --------------------------------------------------------------

	/** Service status and the sign-in methods this deployment offers. No session needed. */
	health() {
		return this._json("/api/health", { auth: false });
	}

	/**
	 * Development sign-in (no password). Only exists on local development servers.
	 * Stores the returned token on this client.
	 * @param {string} name
	 */
	async devLogin(name) {
		const result = await this._json("/api/dev/login", { json: { name }, auth: false });
		this.token = result.token;
		return result;
	}

	/** Account, usage, storage and limits of the signed-in account. */
	me() {
		return this._json("/api/me");
	}

	// --- projects -------------------------------------------------------------

	async listProjects() {
		return (await this._json("/api/projects")).projects;
	}

	/** @param {{ name: string, description?: string, world?: unknown }} fields */
	async createProject(fields) {
		return (await this._json("/api/projects", { json: fields })).project;
	}

	async getProject(projectId) {
		return (await this._json(`/api/projects/${projectId}`)).project;
	}

	/** @param {{ name?: string, description?: string }} fields */
	async updateProject(projectId, fields) {
		return (await this._json(`/api/projects/${projectId}`, { method: "PATCH", json: fields })).project;
	}

	async deleteProject(projectId) {
		await this.request(`/api/projects/${projectId}`, { method: "DELETE" });
	}

	// --- world document ---------------------------------------------------------

	/** @returns {Promise<{ version: number, world: any }>} */
	getWorld(projectId) {
		return this._json(`/api/projects/${projectId}/world`);
	}

	/**
	 * Applies an RFC 6902 JSON Patch made against version `base`.
	 * Throws ArcadiaError with code "version_conflict" (and `details.version`, the
	 * current version) if someone else changed the world first.
	 * @param {string} projectId
	 * @param {number} base
	 * @param {object[]} operations
	 * @returns {Promise<{ version: number }>}
	 */
	patch(projectId, base, operations) {
		return this._json(`/api/projects/${projectId}/patch`, { json: { base, patch: operations } });
	}

	/**
	 * Patch with optimistic-concurrency retry. `build` receives the latest world and
	 * version and returns the operations to apply (or nothing, to give up). After a
	 * conflict the world is fetched again and `build` runs against the newer state.
	 *
	 * @param {string} projectId
	 * @param {(world: any, version: number, attempt: number) => object[] | null | undefined | Promise<object[] | null | undefined>} build
	 * @param {{ maxAttempts?: number, world?: any, version?: number }} [options] pass `world` and `version` to skip the first fetch
	 * @returns {Promise<{ applied: boolean, version: number, attempts: number }>}
	 */
	async patchWithRetry(projectId, build, options = {}) {
		const maxAttempts = options.maxAttempts ?? 5;
		let current = options.version !== undefined ? { world: options.world, version: options.version } : await this.getWorld(projectId);
		for (let attempt = 1; ; attempt++) {
			const operations = await build(current.world, current.version, attempt);
			if (!operations || operations.length === 0) return { applied: false, version: current.version, attempts: attempt };
			try {
				const { version } = await this.patch(projectId, current.version, operations);
				return { applied: true, version, attempts: attempt };
			} catch (error) {
				if (!(error instanceof ArcadiaError) || error.code !== "version_conflict" || attempt >= maxAttempts) throw error;
				// Brief, jittered pause so two editors retrying against each other do not stay in step.
				await sleep(Math.random() * Math.min(400, 20 * 2 ** attempt));
				current = await this.getWorld(projectId);
			}
		}
	}

	/** Operations after `since`. `complete` is false when older ones are no longer kept. */
	listOps(projectId, options = {}) {
		return this._json(`/api/projects/${projectId}/ops`, { query: { since: options.since, limit: options.limit } });
	}

	// --- checkpoints ------------------------------------------------------------

	async listCheckpoints(projectId) {
		return (await this._json(`/api/projects/${projectId}/checkpoints`)).checkpoints;
	}

	async createCheckpoint(projectId, label) {
		return (await this._json(`/api/projects/${projectId}/checkpoints`, { json: { label } })).checkpoint;
	}

	/** Makes the checkpoint the current world, as a new version. Pass `base` to guard against a concurrent edit. */
	restoreCheckpoint(projectId, checkpointId, options = {}) {
		return this._json(`/api/projects/${projectId}/checkpoints/${checkpointId}/restore`, { json: options.base === undefined ? {} : { base: options.base } });
	}

	async deleteCheckpoint(projectId, checkpointId) {
		await this.request(`/api/projects/${projectId}/checkpoints/${checkpointId}`, { method: "DELETE" });
	}

	// --- assets -----------------------------------------------------------------

	async _upload(path, file, options) {
		const name = options.name ?? file.name;
		if (!name) throw new ArcadiaError(0, "missing_name", "Pass a file name");
		const contentType = options.contentType ?? file.type;
		if (!contentType) throw new ArcadiaError(0, "missing_content_type", "Pass a content type");
		const { name: _name, contentType: _type, ...extra } = options;
		const result = await this._json(path, { method: "POST", query: { name, ...extra }, body: file, headers: { "content-type": contentType } });
		return result.asset;
	}

	/**
	 * Uploads a file (Blob, File, ArrayBuffer or typed array).
	 * @param {string} projectId
	 * @param {any} file
	 * @param {{ name?: string, contentType?: string }} [options] taken from the File when omitted
	 */
	uploadAsset(projectId, file, options = {}) {
		return this._upload(`/api/projects/${projectId}/assets`, file, options);
	}

	/**
	 * Imports an audio file exported from Pulse Studio, with optional provenance.
	 * @param {string} projectId
	 * @param {any} file
	 * @param {{ name?: string, contentType?: string, title?: string, credits?: string, license?: string, sourceUrl?: string }} [options]
	 */
	importAudio(projectId, file, options = {}) {
		return this._upload(`/api/projects/${projectId}/audio`, file, options);
	}

	/** @param {{ kind?: "asset" | "audio" }} [options] */
	async listAssets(projectId, options = {}) {
		return (await this._json(`/api/projects/${projectId}/assets`, { query: { kind: options.kind } })).assets;
	}

	async deleteAsset(projectId, assetId) {
		await this.request(`/api/projects/${projectId}/assets/${assetId}`, { method: "DELETE" });
	}

	/** Fetches an asset with the session attached. Returns the Response (use .blob(), .arrayBuffer(), ...). */
	fetchAsset(projectId, assetId, options = {}) {
		return this.request(`/api/projects/${projectId}/assets/${assetId}`, { headers: options.range ? { range: options.range } : {}, signal: options.signal });
	}

	/** Fetches an asset and returns an object URL for <img>, <audio> or a loader. Revoke it when done. */
	async assetObjectUrl(projectId, assetId) {
		return URL.createObjectURL(await (await this.fetchAsset(projectId, assetId)).blob());
	}

	/** Lists the shared stock catalog. */
	listCatalog(options = {}) {
		return this._json("/api/catalog", { query: { prefix: options.prefix, cursor: options.cursor, limit: options.limit } });
	}

	/** Public URL of a stock catalog object. */
	catalogUrl(key) {
		return `${this.baseUrl}/catalog/${key.split("/").map(encodeURIComponent).join("/")}`;
	}

	// --- chat ---------------------------------------------------------------------

	/**
	 * Sends an Anthropic Messages request through the server and returns the full answer.
	 * @param {string} projectId
	 * @param {{ messages: object[], system?: unknown, max_tokens?: number, model?: string, tools?: object[], [key: string]: unknown }} body
	 */
	chat(projectId, body) {
		return this._json(`/api/projects/${projectId}/chat`, { json: { ...body, stream: false } });
	}

	/**
	 * Same, streamed. Calls `onText` for each piece of text and `onEvent` for every
	 * server-sent event. Resolves with the whole text when the stream ends.
	 * @param {string} projectId
	 * @param {{ messages: object[], [key: string]: unknown }} body
	 * @param {{ onText?: (text: string) => void, onEvent?: (event: { event: string, data: any }) => void, signal?: AbortSignal }} [handlers]
	 * @returns {Promise<{ text: string, stopReason: string | null, usage: { input_tokens?: number, output_tokens?: number } }>}
	 */
	async chatStream(projectId, body, handlers = {}) {
		const response = await this.request(`/api/projects/${projectId}/chat`, { json: { ...body, stream: true }, signal: handlers.signal });
		const reader = response.body.getReader();
		const decoder = new TextDecoder();
		const result = { text: "", stopReason: null, usage: {} };
		let buffer = "";
		const dispatch = (block) => {
			let event = "message";
			const data = [];
			for (const line of block.split(/\r?\n/)) {
				if (line.startsWith("event:")) event = line.slice(6).trim();
				else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
			}
			if (data.length === 0) return;
			let payload;
			try {
				payload = JSON.parse(data.join("\n"));
			} catch {
				return;
			}
			handlers.onEvent?.({ event, data: payload });
			if (payload.type === "message_start") Object.assign(result.usage, payload.message?.usage ?? {});
			if (payload.type === "content_block_delta" && payload.delta?.type === "text_delta") {
				result.text += payload.delta.text;
				handlers.onText?.(payload.delta.text);
			}
			if (payload.type === "message_delta") {
				Object.assign(result.usage, payload.usage ?? {});
				result.stopReason = payload.delta?.stop_reason ?? result.stopReason;
			}
			if (payload.type === "error") throw new ArcadiaError(502, "stream_error", payload.error?.message ?? "The model stream reported an error");
		};
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			buffer += decoder.decode(value, { stream: true });
			let boundary;
			while ((boundary = buffer.search(/\r?\n\r?\n/)) !== -1) {
				const block = buffer.slice(0, boundary);
				buffer = buffer.slice(boundary).replace(/^\r?\n\r?\n/, "");
				dispatch(block);
			}
		}
		if (buffer.trim()) dispatch(buffer);
		return result;
	}

	/** The project's chat log, newest first. */
	async chatLog(projectId, options = {}) {
		return (await this._json(`/api/projects/${projectId}/chat`, { query: { limit: options.limit, before: options.before } })).messages;
	}

	// --- publishing ---------------------------------------------------------------

	/** @param {{ slug?: string, runtime?: string, title?: string }} [options] */
	publish(projectId, options = {}) {
		return this._json(`/api/projects/${projectId}/publish`, { json: options });
	}

	async publishStatus(projectId) {
		return (await this._json(`/api/projects/${projectId}/publish`)).published;
	}

	async unpublish(projectId) {
		await this.request(`/api/projects/${projectId}/publish`, { method: "DELETE" });
	}

	/** Loads a published game. Public: works without a session. */
	play(slug) {
		return this._json(`/play/${encodeURIComponent(slug)}`, { auth: false });
	}

	/** Public URL of an asset of a published game. */
	playAssetUrl(slug, assetId) {
		return `${this.baseUrl}/play/${encodeURIComponent(slug)}/assets/${assetId}`;
	}

	// --- Pulse Studio ---------------------------------------------------------------

	/** @param {string} query @param {{ provider?: "all" | "pulse" | "bitmidi" | "midisss", limit?: number }} [options] */
	pulseSearch(query, options = {}) {
		return this._json("/api/pulse/search", { query: { q: query, provider: options.provider, limit: options.limit } });
	}

	/** @param {{ mode: "local" | "split" | "cloud" | "lab", [key: string]: string | number | boolean }} plan */
	pulsePlan(plan) {
		return this._json("/api/pulse/plan", { json: plan });
	}

	// --- realtime -------------------------------------------------------------------

	_socketUrl(path, query) {
		const absolute = new URL(this._url(path, query), typeof location !== "undefined" ? location.href : "http://localhost");
		absolute.protocol = absolute.protocol === "https:" ? "wss:" : "ws:";
		return absolute.toString();
	}

	_openSocket(path, query) {
		if (!this.token) return Promise.reject(new ArcadiaError(401, "not_signed_in", "No session token is set"));
		return this._socketFactory(this._socketUrl(path, query), [WS_PROTOCOL, `${WS_AUTH_PREFIX}${this.token}`]);
	}

	/**
	 * Opens the live editing socket of a project. Accepted patches from every editor
	 * (including this one, see `actor.clientId`) arrive in `onPatch`, in order.
	 *
	 * The connection reconnects by itself. `onGap` is called when messages may have been
	 * missed (after a reconnect, or when a patch does not follow the last one seen): fetch
	 * `listOps(projectId, { since })` or the world again to catch up.
	 *
	 * @param {string} projectId
	 * @param {object} [handlers]
	 * @param {(message: { version: number, base: number, patch: object[], actor: { name: string, clientId: string | null } }) => void} [handlers.onPatch]
	 * @param {(message: { version: number, checkpoint: { id: number, label: string } }) => void} [handlers.onRestore]
	 * @param {(message: { event: "join" | "leave" | "update", peer: { clientId: string, name: string }, data?: unknown }) => void} [handlers.onPresence]
	 * @param {(message: { version: number, you: object, peers: object[] }) => void} [handlers.onHello]
	 * @param {(gap: { have: number | null, current: number }) => void} [handlers.onGap]
	 * @param {(error: { code: string }) => void} [handlers.onError]
	 * @param {(status: string, info?: unknown) => void} [handlers.onStatus] "open", "reconnecting" or "closed"
	 * @param {number} [handlers.version] the version this client already has
	 * @param {number} [handlers.pingMs] keep-alive interval, default 30000; 0 turns it off
	 * @returns {{ ready: Promise<void>, sendPresence: (data: unknown) => boolean, close: () => void, readonly version: number | null, readonly status: string }}
	 */
	live(projectId, handlers = {}) {
		let version = handlers.version ?? null;
		const socket = new ReconnectingSocket(() => this._openSocket(`/api/projects/${projectId}/live`, { client: this.clientId }), {
			onStatus: handlers.onStatus,
			pingMs: handlers.pingMs,
			onMessage: (message) => {
				switch (message.type) {
					case "hello":
						if (version !== null && message.version !== version) handlers.onGap?.({ have: version, current: message.version });
						version = message.version;
						handlers.onHello?.(message);
						break;
					case "patch":
						if (version !== null && message.base !== version) handlers.onGap?.({ have: version, current: message.version });
						version = message.version;
						handlers.onPatch?.(message);
						break;
					case "restore":
						version = message.version;
						handlers.onRestore?.(message);
						break;
					case "presence":
						handlers.onPresence?.(message);
						break;
					case "error":
						handlers.onError?.(message);
						break;
				}
			},
		});
		return {
			ready: socket.ready,
			sendPresence: (data) => socket.send({ type: "presence", data }),
			close: () => socket.close(),
			get version() {
				return version;
			},
			get status() {
				return socket.status;
			},
		};
	}

	/**
	 * Joins a multiplayer room. The first player to join sets `maxPlayers` and `tick`.
	 * Without a tick, each `sendState` is relayed to the other players at once; with a
	 * tick (Hz), the server sends the latest states together in `onTick`.
	 *
	 * @param {string} room
	 * @param {object} [options]
	 * @param {number} [options.maxPlayers]
	 * @param {number} [options.tick] server tick in Hz (0 or omitted = relay only)
	 * @param {(message: { you: { id: string, name: string }, players: object[], states: Record<string, unknown>, config: object }) => void} [options.onWelcome]
	 * @param {(player: { id: string, name: string }) => void} [options.onJoin]
	 * @param {(player: { id: string, name: string }) => void} [options.onLeave]
	 * @param {(from: string, data: unknown) => void} [options.onState]
	 * @param {(from: string, data: unknown) => void} [options.onEvent]
	 * @param {(tick: { seq: number, t: number, states: Record<string, unknown> }) => void} [options.onTick]
	 * @param {(error: { code: string }) => void} [options.onError]
	 * @param {(status: string, info?: unknown) => void} [options.onStatus] "open", "reconnecting" or "closed"
	 * @param {number} [options.pingMs] keep-alive interval, default 30000; 0 turns it off
	 */
	room(room, options = {}) {
		const socket = new ReconnectingSocket(() => this._openSocket(`/api/rooms/${encodeURIComponent(room)}/ws`, { max: options.maxPlayers, tick: options.tick }), {
			onStatus: options.onStatus,
			pingMs: options.pingMs,
			onMessage: (message) => {
				switch (message.type) {
					case "welcome":
						options.onWelcome?.(message);
						break;
					case "join":
						options.onJoin?.(message.player);
						break;
					case "leave":
						options.onLeave?.(message.player);
						break;
					case "state":
						options.onState?.(message.from, message.data);
						break;
					case "event":
						options.onEvent?.(message.from, message.data);
						break;
					case "tick":
						options.onTick?.(message);
						break;
					case "error":
						options.onError?.(message);
						break;
				}
			},
		});
		return {
			ready: socket.ready,
			/** Your latest state (position, score, ...). Keep it small: the server caps message size. */
			sendState: (data) => socket.send({ type: "state", data }),
			/** A one-off event for everyone else, or for one player when `to` is given. */
			sendEvent: (data, to) => socket.send(to === undefined ? { type: "event", data } : { type: "event", data, to }),
			close: () => socket.close(),
			get status() {
				return socket.status;
			},
		};
	}

	roomInfo(room) {
		return this._json(`/api/rooms/${encodeURIComponent(room)}`);
	}
}

export default ArcadiaCloud;
