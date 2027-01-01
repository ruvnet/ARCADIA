/**
 * RoomDO: one Durable Object per multiplayer room ("room:<name>").
 *
 * Players connect with hibernatable WebSockets. By default the room is purely
 * event driven: it relays each small state message to the other players and can
 * hibernate between messages, which costs close to nothing while a room is quiet.
 *
 * A room can instead be created with a server tick (`?tick=<Hz>`): the object then
 * batches the latest state of each player into one snapshot per tick. A running
 * timer keeps the object in memory, and memory time is what Durable Objects bill
 * for (about $4 per always-on room-month at list price, see README), so the timer
 * stops by itself after `roomTickIdleMs` without input and restarts on the next one.
 *
 * Rooms hold no tenant data and are the one place where accounts meet, so other
 * players only ever see a per-connection id and a display name, never an account id.
 */

import { DurableObject } from "cloudflare:workers";
import { WS_PROTOCOL } from "../auth";
import { getLimits } from "../config";

export interface RoomConfig {
	maxPlayers: number;
	tickHz: number;
	createdAt: number;
}

export interface RoomInfo {
	exists: boolean;
	players: number;
	maxPlayers: number;
	tickHz: number;
	ticking: boolean;
}

interface PlayerAttachment {
	id: string;
	name: string;
	account: string;
	joinedAt: number;
	state?: unknown;
}

const CLOSE_ROOM_FULL = 4001;
const TAG_PLAYER = "player";
const encoder = new TextEncoder();

export class RoomDO extends DurableObject<Env> {
	private config: RoomConfig | null = null;
	private states = new Map<string, unknown>();
	private dirty = new Set<string>();
	private timer: ReturnType<typeof setInterval> | null = null;
	private tickSeq = 0;
	private lastInput = 0;
	private rate = new Map<WebSocket, { second: number; count: number; warned: boolean }>();

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS room (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
		const rows = ctx.storage.sql.exec<{ v: string }>("SELECT v FROM room WHERE k = 'config'").toArray();
		if (rows.length > 0) this.config = JSON.parse((rows[0] as { v: string }).v) as RoomConfig;
		// After hibernation memory is empty; the last known state of each player
		// travels with its socket, so late joiners still get a full picture.
		for (const socket of ctx.getWebSockets(TAG_PLAYER)) {
			const player = socket.deserializeAttachment() as PlayerAttachment | null;
			if (player && player.state !== undefined) this.states.set(player.id, player.state);
		}
		ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
	}

	private players(except?: WebSocket): { socket: WebSocket; player: PlayerAttachment }[] {
		const out: { socket: WebSocket; player: PlayerAttachment }[] = [];
		for (const socket of this.ctx.getWebSockets(TAG_PLAYER)) {
			if (socket === except) continue;
			const player = socket.deserializeAttachment() as PlayerAttachment | null;
			if (player) out.push({ socket, player });
		}
		return out;
	}

	private send(socket: WebSocket, message: unknown): void {
		try {
			socket.send(typeof message === "string" ? message : JSON.stringify(message));
		} catch {
			// Peer already gone; its close event cleans up.
		}
	}

	private broadcast(message: unknown, except?: WebSocket): void {
		const text = JSON.stringify(message);
		for (const { socket } of this.players(except)) this.send(socket, text);
	}

	private reset(): void {
		this.stopTick();
		this.config = null;
		this.states.clear();
		this.dirty.clear();
		this.rate.clear();
		this.tickSeq = 0;
		this.ctx.storage.sql.exec("DELETE FROM room");
	}

	// --- server tick ----------------------------------------------------------

	private startTick(): void {
		if (this.timer !== null || !this.config || this.config.tickHz <= 0) return;
		this.timer = setInterval(() => this.tick(), Math.round(1000 / this.config.tickHz));
	}

	private stopTick(): void {
		if (this.timer !== null) clearInterval(this.timer);
		this.timer = null;
	}

	private tick(): void {
		const now = Date.now();
		// Stop as soon as nobody is playing so the object can leave memory and stop billing.
		if (this.players().length === 0 || now - this.lastInput > getLimits(this.env).roomTickIdleMs) {
			this.stopTick();
			return;
		}
		if (this.dirty.size === 0) return;
		const states: Record<string, unknown> = {};
		for (const id of this.dirty) states[id] = this.states.get(id) ?? null;
		this.dirty.clear();
		this.tickSeq += 1;
		this.broadcast({ type: "tick", seq: this.tickSeq, t: now, states });
	}

	// --- RPC ------------------------------------------------------------------

	info(): RoomInfo {
		const players = this.players().length;
		if (!this.config || players === 0) return { exists: false, players: 0, maxPlayers: 0, tickHz: 0, ticking: false };
		return { exists: true, players, maxPlayers: this.config.maxPlayers, tickHz: this.config.tickHz, ticking: this.timer !== null };
	}

	// --- join -----------------------------------------------------------------

	/**
	 * WebSocket upgrade for GET /api/rooms/:room/ws. Reached only through the Worker,
	 * which authenticates the caller and passes identity in x-arcadia-* headers.
	 * The first player to join an empty room sets its size and tick rate.
	 */
	override async fetch(request: Request): Promise<Response> {
		if ((request.headers.get("upgrade") ?? "").toLowerCase() !== "websocket") {
			return new Response("Expected a WebSocket upgrade", { status: 426 });
		}
		const limits = getLimits(this.env);
		const url = new URL(request.url);
		const account = request.headers.get("x-arcadia-account") ?? "";
		const name = decodeURIComponent(request.headers.get("x-arcadia-name") ?? "") || "player";
		const current = this.players();

		if (!this.config || current.length === 0) {
			this.reset();
			const wantedPlayers = Number(url.searchParams.get("max") ?? limits.roomDefaultPlayers);
			const wantedTick = Number(url.searchParams.get("tick") ?? 0);
			this.config = {
				maxPlayers: Math.min(limits.roomMaxPlayers, Math.max(1, Number.isFinite(wantedPlayers) ? Math.floor(wantedPlayers) : limits.roomDefaultPlayers)),
				tickHz: Math.min(limits.roomMaxTickHz, Math.max(0, Number.isFinite(wantedTick) ? Math.floor(wantedTick) : 0)),
				createdAt: Date.now(),
			};
			this.ctx.storage.sql.exec("INSERT INTO room (k, v) VALUES ('config', ?)", JSON.stringify(this.config));
		}

		const pair = new WebSocketPair();
		const client = pair[0];
		const server = pair[1];
		const offered = (request.headers.get("sec-websocket-protocol") ?? "").split(",").map((value) => value.trim());
		const headers = new Headers();
		if (offered.includes(WS_PROTOCOL)) headers.set("sec-websocket-protocol", WS_PROTOCOL);

		if (current.length >= this.config.maxPlayers) {
			// Accept and close with a reason: a browser cannot read the status of a refused handshake.
			server.accept();
			server.send(JSON.stringify({ type: "error", code: "room_full", maxPlayers: this.config.maxPlayers }));
			server.close(CLOSE_ROOM_FULL, "room full");
			return new Response(null, { status: 101, webSocket: client, headers });
		}

		const player: PlayerAttachment = { id: crypto.randomUUID().slice(0, 8), name, account, joinedAt: Date.now() };
		this.ctx.acceptWebSocket(server, [TAG_PLAYER]);
		server.serializeAttachment(player);

		const states: Record<string, unknown> = {};
		for (const [id, state] of this.states) states[id] = state;
		this.send(server, {
			type: "welcome",
			you: { id: player.id, name: player.name },
			config: { maxPlayers: this.config.maxPlayers, tickHz: this.config.tickHz },
			players: current.map(({ player: other }) => ({ id: other.id, name: other.name })),
			states,
		});
		this.broadcast({ type: "join", player: { id: player.id, name: player.name } }, server);
		return new Response(null, { status: 101, webSocket: client, headers });
	}

	// --- messages -------------------------------------------------------------

	/** Returns false when this socket has used up its messages for the current second. */
	private withinRate(socket: WebSocket, limit: number): boolean {
		const second = Math.floor(Date.now() / 1000);
		let entry = this.rate.get(socket);
		if (!entry || entry.second !== second) {
			entry = { second, count: 0, warned: false };
			this.rate.set(socket, entry);
		}
		entry.count += 1;
		if (entry.count <= limit) return true;
		if (!entry.warned) {
			entry.warned = true;
			this.send(socket, { type: "error", code: "rate_limited" });
		}
		return false;
	}

	override webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): void {
		const limits = getLimits(this.env);
		const player = socket.deserializeAttachment() as PlayerAttachment | null;
		if (!player || !this.config) return;
		if (!this.withinRate(socket, limits.roomMaxMessagesPerSecond)) return;
		if (typeof message !== "string") {
			this.send(socket, { type: "error", code: "text_only" });
			return;
		}
		if (message.length > limits.roomMaxMessageBytes || encoder.encode(message).byteLength > limits.roomMaxMessageBytes) {
			this.send(socket, { type: "error", code: "message_too_large", maxBytes: limits.roomMaxMessageBytes });
			return;
		}
		let payload: { type?: unknown; data?: unknown; to?: unknown };
		try {
			payload = JSON.parse(message);
		} catch {
			this.send(socket, { type: "error", code: "invalid_json" });
			return;
		}

		switch (payload?.type) {
			case "state": {
				const data = payload.data ?? null;
				this.states.set(player.id, data);
				socket.serializeAttachment({ ...player, state: data });
				this.lastInput = Date.now();
				if (this.config.tickHz > 0) {
					this.dirty.add(player.id);
					this.startTick();
				} else {
					this.broadcast({ type: "state", from: player.id, data }, socket);
				}
				break;
			}
			case "event": {
				const out = { type: "event", from: player.id, data: payload.data ?? null };
				if (typeof payload.to === "string") {
					const target = this.players(socket).find(({ player: other }) => other.id === payload.to);
					if (target) this.send(target.socket, out);
				} else {
					this.broadcast(out, socket);
				}
				break;
			}
			default:
				this.send(socket, { type: "error", code: "unknown_type" });
		}
	}

	override webSocketClose(socket: WebSocket, code: number, reason: string): void {
		const player = socket.deserializeAttachment() as PlayerAttachment | null;
		try {
			socket.close(code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code) ? code : 1000, reason);
		} catch {}
		this.rate.delete(socket);
		if (!player) return;
		this.states.delete(player.id);
		this.dirty.delete(player.id);
		const remaining = this.players(socket);
		if (remaining.length === 0) {
			// Empty room: forget everything so the object stores nothing and can be collected.
			this.reset();
			return;
		}
		this.broadcast({ type: "leave", player: { id: player.id, name: player.name } }, socket);
	}

	override webSocketError(socket: WebSocket): void {
		this.webSocketClose(socket, 1011, "socket error");
	}
}
