/** Shared test helpers. Tests call the real Worker through `exports.default.fetch`. */

import { env, exports } from "cloudflare:workers";

/** A local hostname, so the dev login provider accepts the request. */
export const BASE = "http://localhost";

export interface ApiOptions {
	method?: string;
	token?: string;
	json?: unknown;
	body?: BodyInit;
	headers?: Record<string, string>;
	base?: string;
}

export function api(path: string, options: ApiOptions = {}): Promise<Response> {
	const headers = new Headers(options.headers);
	if (options.token) headers.set("authorization", `Bearer ${options.token}`);
	let body = options.body;
	if (options.json !== undefined) {
		headers.set("content-type", "application/json");
		body = JSON.stringify(options.json);
	}
	return exports.default.fetch(
		new Request(`${options.base ?? BASE}${path}`, { method: options.method ?? (body !== undefined ? "POST" : "GET"), headers, ...(body !== undefined ? { body } : {}) }),
	);
}

let counter = 0;
/** A name that is unique within the test file and unlikely to repeat across files. */
export function unique(prefix: string): string {
	counter += 1;
	return `${prefix}-${counter}-${crypto.randomUUID().slice(0, 6)}`;
}

export interface Login {
	token: string;
	account: { id: string; name: string };
}

export async function login(name: string = unique("user")): Promise<Login> {
	const response = await api("/api/dev/login", { json: { name } });
	if (response.status !== 200) throw new Error(`login failed: ${response.status} ${await response.text()}`);
	return (await response.json()) as Login;
}

export async function createProject(token: string, name = unique("project"), world?: unknown): Promise<{ id: string; name: string; version: number }> {
	const response = await api("/api/projects", { token, json: world === undefined ? { name } : { name, world } });
	if (response.status !== 201) throw new Error(`createProject failed: ${response.status} ${await response.text()}`);
	return ((await response.json()) as { project: { id: string; name: string; version: number } }).project;
}

export async function getWorld(token: string, projectId: string): Promise<{ version: number; world: any }> {
	const response = await api(`/api/projects/${projectId}/world`, { token });
	if (response.status !== 200) throw new Error(`getWorld failed: ${response.status} ${await response.text()}`);
	return (await response.json()) as { version: number; world: any };
}

export function patch(token: string, projectId: string, base: number, ops: unknown[], headers: Record<string, string> = {}): Promise<Response> {
	return api(`/api/projects/${projectId}/patch`, { token, json: { base, patch: ops }, headers });
}

export async function errorCode(response: Response): Promise<string> {
	const body = (await response.json()) as { error?: { code?: string } };
	return body.error?.code ?? "";
}

/** The account's control object, for setting per-account limits the way an operator would. */
export function accountObject(accountId: string) {
	return exports.AccountDO.getByName(`account:${accountId}`);
}

/** Requests the mock upstream received whose recorded JSON contains `marker`. */
export async function mockCalls(marker: string, service?: "ai" | "pulse"): Promise<{ service: string; headers: Record<string, string>; body: any }[]> {
	const url = new URL("/__mock/calls", env.MOCK_ORIGIN);
	url.searchParams.set("contains", marker);
	if (service) url.searchParams.set("service", service);
	const response = await fetch(url);
	return ((await response.json()) as { calls: { service: string; headers: Record<string, string>; body: any }[] }).calls;
}

/** PNG signature followed by filler: enough to pass the content check. */
export function pngBytes(size = 256): Uint8Array {
	const bytes = new Uint8Array(size);
	bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	for (let i = 8; i < size; i++) bytes[i] = i % 251;
	return bytes;
}

/** Minimal RIFF/WAVE header followed by silence. */
export function wavBytes(size = 512): Uint8Array {
	const bytes = new Uint8Array(size);
	bytes.set(new TextEncoder().encode("RIFF"), 0);
	new DataView(bytes.buffer).setUint32(4, size - 8, true);
	bytes.set(new TextEncoder().encode("WAVEfmt "), 8);
	return bytes;
}

export function upload(token: string, projectId: string, name: string, type: string, bytes: Uint8Array, route: "assets" | "audio" = "assets", query = ""): Promise<Response> {
	return api(`/api/projects/${projectId}/${route}?name=${encodeURIComponent(name)}${query}`, {
		token,
		method: "POST",
		body: bytes,
		headers: { "content-type": type },
	});
}

// --- WebSockets ---------------------------------------------------------------

export class TestSocket {
	readonly messages: any[] = [];
	closed: { code: number; reason: string } | null = null;
	private waiters: (() => void)[] = [];

	constructor(readonly socket: WebSocket) {
		socket.accept();
		socket.addEventListener("message", (event) => {
			let parsed: unknown = event.data;
			try {
				parsed = JSON.parse(String(event.data));
			} catch {}
			this.messages.push(parsed);
			this.wake();
		});
		socket.addEventListener("close", (event) => {
			this.closed = { code: event.code, reason: event.reason };
			this.wake();
		});
	}

	private wake(): void {
		for (const waiter of this.waiters.splice(0)) waiter();
	}

	send(message: unknown): void {
		this.socket.send(typeof message === "string" ? message : JSON.stringify(message));
	}

	/** Removes and returns the first received message that matches, waiting for it if needed. */
	async next(match: (message: any) => boolean = () => true, timeoutMs = 3000): Promise<any> {
		const deadline = Date.now() + timeoutMs;
		for (;;) {
			const index = this.messages.findIndex(match);
			if (index !== -1) return this.messages.splice(index, 1)[0];
			const left = deadline - Date.now();
			if (left <= 0) throw new Error(`no matching message within ${timeoutMs} ms; got ${JSON.stringify(this.messages)}; closed=${JSON.stringify(this.closed)}`);
			await new Promise<void>((resolve) => {
				const timer = setTimeout(resolve, left);
				this.waiters.push(() => {
					clearTimeout(timer);
					resolve();
				});
			});
		}
	}

	async waitClosed(timeoutMs = 3000): Promise<{ code: number; reason: string }> {
		const deadline = Date.now() + timeoutMs;
		while (!this.closed) {
			const left = deadline - Date.now();
			if (left <= 0) throw new Error("socket did not close in time");
			await new Promise<void>((resolve) => {
				const timer = setTimeout(resolve, left);
				this.waiters.push(() => {
					clearTimeout(timer);
					resolve();
				});
			});
		}
		return this.closed;
	}

	close(code = 1000, reason = "done"): void {
		try {
			this.socket.close(code, reason);
		} catch {}
	}
}

/** Opens a WebSocket through the Worker. Returns the raw response when the upgrade is refused. */
export async function openSocket(path: string, token: string | null, headers: Record<string, string> = {}): Promise<{ response: Response; socket: TestSocket | null }> {
	const all = new Headers({ upgrade: "websocket", connection: "Upgrade", ...headers });
	if (token) all.set("authorization", `Bearer ${token}`);
	const response = await exports.default.fetch(new Request(`${BASE}${path}`, { headers: all }));
	return { response, socket: response.webSocket ? new TestSocket(response.webSocket) : null };
}

export async function mustOpen(path: string, token: string, headers: Record<string, string> = {}): Promise<TestSocket> {
	const { response, socket } = await openSocket(path, token, headers);
	if (!socket) throw new Error(`upgrade refused: ${response.status} ${await response.text()}`);
	return socket;
}
