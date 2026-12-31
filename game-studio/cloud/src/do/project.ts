/**
 * ProjectDO: one SQLite-backed Durable Object per project
 * ("account:<accountId>:project:<projectId>").
 *
 * It is the single writer for a project's world document, so optimistic
 * concurrency needs no locks: a patch is accepted only if its `base` equals the
 * current version, and the object processes one call at a time.
 *
 * Storage layout (all in this object's own SQLite database):
 *   meta               identity and the version of the stored snapshot
 *   snapshot           the world as JSON, cut into 1 MiB BLOB chunks
 *   ops                append-only operation log, one row per accepted change
 *   checkpoints(+chunks)  named full copies of the world
 *   chat               the project's chat log
 *
 * A patch writes ONE small row (the op; the current version is the newest op's
 * version). The full document is rewritten only every
 * SNAPSHOT_EVERY_OPS patches; on a cold start the object loads the last snapshot
 * and replays the ops after it.
 */

import { DurableObject } from "cloudflare:workers";
import { WS_PROTOCOL } from "../auth";
import { getLimits } from "../config";
import { projectDoName } from "../ids";
import { applyPatch, JsonPatchError, type JsonValue } from "../lib/jsonpatch";

export interface ProjectIdent {
	accountId: string;
	projectId: string;
}

export interface Actor {
	accountId: string;
	name: string;
	clientId?: string;
}

export interface OpRecord {
	version: number;
	base: number;
	kind: "init" | "patch" | "restore";
	actor: string;
	client: string | null;
	patch: unknown;
	createdAt: number;
}

export interface CheckpointRecord {
	id: number;
	label: string;
	version: number;
	bytes: number;
	createdBy: string;
	createdAt: number;
}

export interface ChatRecord {
	id: number;
	role: string;
	content: string;
	model: string | null;
	tokensIn: number | null;
	tokensOut: number | null;
	createdAt: number;
}

export type PatchResult =
	| { ok: true; version: number }
	| { ok: false; reason: "conflict"; version: number }
	| { ok: false; reason: "invalid"; version: number; index: number; message: string }
	| { ok: false; reason: "too_large"; version: number; maxBytes: number };

export type RestoreResult =
	| { ok: true; version: number; checkpoint: CheckpointRecord }
	| { ok: false; reason: "conflict"; version: number }
	| { ok: false; reason: "not_found"; version: number };

export type CheckpointResult = { ok: true; checkpoint: CheckpointRecord } | { ok: false; reason: "limit"; max: number };

export type CreateResult = { ok: true; version: number } | { ok: false; reason: "exists" | "invalid" | "too_large"; message?: string };

const CHUNK_BYTES = 1024 * 1024;
const SNAPSHOT_EVERY_OPS = 32;
const SNAPSHOT_EVERY_BYTES = 512 * 1024;
const OPLOG_RETAIN = 500;
const CHAT_RETAIN = 1000;
const TOUCH_INTERVAL_MS = 30_000;
const MAX_PRESENCE_BYTES = 2048;
const CLOSE_PROJECT_DELETED = 4004;
const CLOSE_TOO_MANY = 4001;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

interface LiveAttachment {
	clientId: string;
	name: string;
	joinedAt: number;
}

export class ProjectDO extends DurableObject<Env> {
	private ident: ProjectIdent | null = null;
	private loaded = false;
	private world: JsonValue = {};
	private version = 0;
	private snapshotVersion = 0;
	private opsBytesSinceSnapshot = 0;
	/** Upper bound for the UTF-8 size of the serialized world. Exact right after a snapshot. */
	private sizeBound = 0;
	private lastTouch = 0;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.schema();
		// Keep-alive pings are answered by the runtime without waking the object.
		ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
	}

	private get sql(): SqlStorage {
		return this.ctx.storage.sql;
	}

	private schema(): void {
		const sql = this.sql;
		sql.exec("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
		sql.exec("CREATE TABLE IF NOT EXISTS snapshot (seq INTEGER PRIMARY KEY, data BLOB NOT NULL)");
		sql.exec(
			`CREATE TABLE IF NOT EXISTS ops (
				version INTEGER PRIMARY KEY, base INTEGER NOT NULL, kind TEXT NOT NULL, actor TEXT NOT NULL,
				client TEXT, patch TEXT NOT NULL, bytes INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
		);
		sql.exec(
			`CREATE TABLE IF NOT EXISTS checkpoints (
				id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT NOT NULL, version INTEGER NOT NULL,
				bytes INTEGER NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL)`,
		);
		sql.exec(
			`CREATE TABLE IF NOT EXISTS checkpoint_chunks (
				checkpoint_id INTEGER NOT NULL, seq INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (checkpoint_id, seq))`,
		);
		sql.exec(
			`CREATE TABLE IF NOT EXISTS chat (
				id INTEGER PRIMARY KEY AUTOINCREMENT, role TEXT NOT NULL, content TEXT NOT NULL, model TEXT,
				tokens_in INTEGER, tokens_out INTEGER, created_at INTEGER NOT NULL)`,
		);
	}

	// --- small storage helpers ------------------------------------------------

	private meta(key: string): string | null {
		const rows = this.sql.exec<{ v: string }>("SELECT v FROM meta WHERE k = ?", key).toArray();
		return rows.length > 0 ? (rows[0] as { v: string }).v : null;
	}

	/**
	 * The current version as storage knows it: the newest row of the op log, or null for a
	 * project that has no document yet. Deriving it from the log (instead of a counter row)
	 * keeps an accepted patch to a single row written.
	 */
	private storedVersion(): number | null {
		return this.sql.exec<{ v: number | null }>("SELECT MAX(version) AS v FROM ops").one().v;
	}

	private setMeta(key: string, value: string | number): void {
		this.sql.exec("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", key, String(value));
	}

	private writeChunks(table: "snapshot" | "checkpoint_chunks", bytes: Uint8Array, checkpointId?: number): void {
		for (let seq = 0, offset = 0; offset < bytes.byteLength || seq === 0; seq++, offset += CHUNK_BYTES) {
			const chunk = bytes.slice(offset, offset + CHUNK_BYTES).buffer;
			if (table === "snapshot") this.sql.exec("INSERT INTO snapshot (seq, data) VALUES (?, ?)", seq, chunk);
			else this.sql.exec("INSERT INTO checkpoint_chunks (checkpoint_id, seq, data) VALUES (?, ?, ?)", checkpointId, seq, chunk);
		}
	}

	private readChunks(rows: { data: ArrayBuffer }[]): string {
		const total = rows.reduce((sum, row) => sum + row.data.byteLength, 0);
		const bytes = new Uint8Array(total);
		let offset = 0;
		for (const row of rows) {
			bytes.set(new Uint8Array(row.data), offset);
			offset += row.data.byteLength;
		}
		return decoder.decode(bytes);
	}

	/** Writes the given serialized world as the snapshot for the current version. */
	private writeSnapshot(json: string): void {
		const bytes = encoder.encode(json);
		this.sql.exec("DELETE FROM snapshot");
		this.writeChunks("snapshot", bytes);
		this.setMeta("snapshot_version", this.version);
		this.snapshotVersion = this.version;
		this.opsBytesSinceSnapshot = 0;
		this.sizeBound = bytes.byteLength;
		// Ops at or before the snapshot are only history now; keep a bounded tail of them.
		this.sql.exec("DELETE FROM ops WHERE version <= ?", this.version - OPLOG_RETAIN);
	}

	/**
	 * Runs storage writes as one transaction. If it fails, storage has rolled back but
	 * fields in memory may already have moved, so the cached state is dropped and the
	 * next call reloads from storage.
	 */
	private commit(write: () => void): void {
		try {
			this.ctx.storage.transactionSync(write);
		} catch (error) {
			this.loaded = false;
			throw error;
		}
	}

	// --- identity and loading -------------------------------------------------

	/**
	 * Every call names the account and project it acts for. The object checks that
	 * against its own name and against what it stored on first use, so even a routing
	 * bug in the Worker could not make one tenant's object serve another tenant.
	 */
	private guard(ident: ProjectIdent): void {
		const name = this.ctx.id.name;
		if (name !== undefined && name !== projectDoName(ident.accountId, ident.projectId)) {
			throw new Error("project identity does not match this object");
		}
		if (this.ident === null) {
			const accountId = this.meta("account_id");
			const projectId = this.meta("project_id");
			if (accountId !== null && projectId !== null) {
				this.ident = { accountId, projectId };
			} else {
				this.setMeta("account_id", ident.accountId);
				this.setMeta("project_id", ident.projectId);
				this.ident = { accountId: ident.accountId, projectId: ident.projectId };
			}
		}
		if (this.ident.accountId !== ident.accountId || this.ident.projectId !== ident.projectId) {
			throw new Error("project identity does not match this object");
		}
	}

	private initialize(json: string, world: JsonValue, actor: string): void {
		this.commit(() => {
			this.version = 1;
			this.setMeta("created_at", Date.now());
			this.sql.exec(
				"INSERT INTO ops (version, base, kind, actor, client, patch, bytes, created_at) VALUES (1, 0, 'init', ?, NULL, 'null', 0, ?)",
				actor,
				Date.now(),
			);
			this.writeSnapshot(json);
		});
		this.world = world;
		this.loaded = true;
	}

	private load(): void {
		if (this.loaded) return;
		const version = this.storedVersion();
		if (version === null) {
			// The project row exists (the Worker checked) but the document was never written,
			// for example because project creation was interrupted. Start from an empty world.
			this.initialize("{}", {}, "system");
			return;
		}
		this.version = version;
		this.snapshotVersion = Number(this.meta("snapshot_version") ?? 0);
		const json = this.readChunks(this.sql.exec<{ data: ArrayBuffer }>("SELECT data FROM snapshot ORDER BY seq").toArray());
		let world = JSON.parse(json) as JsonValue;
		let bound = encoder.encode(json).byteLength;
		let pendingBytes = 0;
		const pending = this.sql
			.exec<{ version: number; patch: string; bytes: number }>("SELECT version, patch, bytes FROM ops WHERE version > ? AND kind = 'patch' ORDER BY version", this.snapshotVersion)
			.toArray();
		for (const op of pending) {
			world = applyPatch(world, JSON.parse(op.patch), { maxOps: Number.MAX_SAFE_INTEGER });
			bound += op.bytes;
			pendingBytes += op.bytes;
		}
		this.world = world;
		this.sizeBound = bound;
		this.opsBytesSinceSnapshot = pendingBytes;
		this.loaded = true;
	}

	/** Tells D1 (the project index) about activity, at most once per TOUCH_INTERVAL_MS. */
	private touch(force = false): void {
		const now = Date.now();
		if (!force && now - this.lastTouch < TOUCH_INTERVAL_MS) return;
		this.lastTouch = now;
		const ident = this.ident;
		if (!ident) return;
		this.ctx.waitUntil(
			this.env.DB.prepare("UPDATE projects SET version = ?1, updated_at = ?2 WHERE id = ?3 AND account_id = ?4")
				.bind(this.version, now, ident.projectId, ident.accountId)
				.run()
				.catch(() => {}),
		);
	}

	// --- world document -------------------------------------------------------

	/** Creates the document with an initial world. Fails if the project already has one. */
	create(ident: ProjectIdent, worldJson: string, actor: Actor): CreateResult {
		this.guard(ident);
		if (this.storedVersion() !== null) return { ok: false, reason: "exists" };
		const max = getLimits(this.env).maxWorldBytes;
		if (encoder.encode(worldJson).byteLength > max) return { ok: false, reason: "too_large" };
		let world: JsonValue;
		try {
			world = JSON.parse(worldJson) as JsonValue;
		} catch {
			return { ok: false, reason: "invalid", message: "world is not valid JSON" };
		}
		this.initialize(JSON.stringify(world), world, actor.name);
		return { ok: true, version: this.version };
	}

	/** Returns the world as JSON text plus its version. The text is passed through unparsed. */
	getWorld(ident: ProjectIdent): { version: number; json: string } {
		this.guard(ident);
		this.load();
		return { version: this.version, json: JSON.stringify(this.world) };
	}

	head(ident: ProjectIdent): { version: number; connections: number; checkpoints: number } {
		this.guard(ident);
		this.load();
		const checkpoints = this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM checkpoints").one().n;
		return { version: this.version, connections: this.ctx.getWebSockets().length, checkpoints };
	}

	/**
	 * Applies an RFC 6902 patch if `base` is the current version. All operations
	 * apply or none do. On a version mismatch nothing changes and the current
	 * version is returned so the client can rebase.
	 */
	applyPatch(ident: ProjectIdent, base: number, patchJson: string, actor: Actor): PatchResult {
		this.guard(ident);
		this.load();
		if (base !== this.version) return { ok: false, reason: "conflict", version: this.version };

		const limits = getLimits(this.env);
		let operations: unknown;
		let next: JsonValue;
		try {
			operations = JSON.parse(patchJson);
			next = applyPatch(this.world, operations, { maxOps: limits.maxPatchOps });
		} catch (error) {
			const index = error instanceof JsonPatchError ? error.index : -1;
			const message = error instanceof Error ? error.message : "invalid patch";
			return { ok: false, reason: "invalid", version: this.version, index, message };
		}

		// A patch can grow the document by at most its own size, except "copy", which can
		// duplicate existing content. Only pay for an exact measurement when it matters.
		const patchBytes = encoder.encode(patchJson).byteLength;
		const hasCopy = (operations as { op?: unknown }[]).some((op) => op?.op === "copy");
		let bound = this.sizeBound + patchBytes;
		let exactJson: string | undefined;
		if (hasCopy || bound > limits.maxWorldBytes) {
			exactJson = JSON.stringify(next);
			bound = encoder.encode(exactJson).byteLength;
			if (bound > limits.maxWorldBytes) {
				return { ok: false, reason: "too_large", version: this.version, maxBytes: limits.maxWorldBytes };
			}
		}

		const version = this.version + 1;
		const pendingBytes = this.opsBytesSinceSnapshot + patchBytes;
		const snapshotDue = version - this.snapshotVersion >= SNAPSHOT_EVERY_OPS || pendingBytes >= SNAPSHOT_EVERY_BYTES;

		// Persist first; memory is only updated once storage has accepted the change.
		this.commit(() => {
			this.sql.exec(
				"INSERT INTO ops (version, base, kind, actor, client, patch, bytes, created_at) VALUES (?, ?, 'patch', ?, ?, ?, ?, ?)",
				version,
				base,
				actor.name,
				actor.clientId ?? null,
				patchJson,
				patchBytes,
				Date.now(),
			);
			this.version = version;
			if (snapshotDue) this.writeSnapshot(exactJson ?? JSON.stringify(next));
		});
		this.world = next;
		if (!snapshotDue) {
			this.sizeBound = bound;
			this.opsBytesSinceSnapshot = pendingBytes;
		}

		this.broadcast(
			`{"type":"patch","version":${version},"base":${base},"actor":${JSON.stringify({ name: actor.name, clientId: actor.clientId ?? null })},"patch":${patchJson}}`,
		);
		this.touch();
		return { ok: true, version };
	}

	/** Operations after version `since`, oldest first. `complete` is false if older ones were trimmed. */
	listOps(ident: ProjectIdent, since: number, limit: number): { version: number; ops: OpRecord[]; complete: boolean } {
		this.guard(ident);
		this.load();
		const rows = this.sql
			.exec<{ version: number; base: number; kind: OpRecord["kind"]; actor: string; client: string | null; patch: string; created_at: number }>(
				"SELECT version, base, kind, actor, client, patch, created_at FROM ops WHERE version > ? ORDER BY version LIMIT ?",
				since,
				Math.min(Math.max(1, limit), 500),
			)
			.toArray();
		const oldest = this.sql.exec<{ v: number | null }>("SELECT MIN(version) AS v FROM ops").one().v ?? this.version + 1;
		return {
			version: this.version,
			complete: since + 1 >= oldest,
			ops: rows.map((row) => ({
				version: row.version,
				base: row.base,
				kind: row.kind,
				actor: row.actor,
				client: row.client,
				patch: JSON.parse(row.patch),
				createdAt: row.created_at,
			})),
		};
	}

	// --- checkpoints ----------------------------------------------------------

	private checkpointRow(row: { id: number; label: string; version: number; bytes: number; created_by: string; created_at: number }): CheckpointRecord {
		return { id: row.id, label: row.label, version: row.version, bytes: row.bytes, createdBy: row.created_by, createdAt: row.created_at };
	}

	listCheckpoints(ident: ProjectIdent): CheckpointRecord[] {
		this.guard(ident);
		return this.sql
			.exec<{ id: number; label: string; version: number; bytes: number; created_by: string; created_at: number }>(
				"SELECT id, label, version, bytes, created_by, created_at FROM checkpoints ORDER BY id DESC",
			)
			.toArray()
			.map((row) => this.checkpointRow(row));
	}

	/** Stores a full, named copy of the current world. */
	createCheckpoint(ident: ProjectIdent, label: string, actor: Actor): CheckpointResult {
		this.guard(ident);
		this.load();
		const max = getLimits(this.env).maxCheckpoints;
		if (this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM checkpoints").one().n >= max) {
			return { ok: false, reason: "limit", max };
		}
		const bytes = encoder.encode(JSON.stringify(this.world));
		const now = Date.now();
		let id = 0;
		this.commit(() => {
			id = this.sql
				.exec<{ id: number }>(
					"INSERT INTO checkpoints (label, version, bytes, created_by, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id",
					label,
					this.version,
					bytes.byteLength,
					actor.name,
					now,
				)
				.one().id;
			this.writeChunks("checkpoint_chunks", bytes, id);
		});
		this.touch(true);
		return { ok: true, checkpoint: { id, label, version: this.version, bytes: bytes.byteLength, createdBy: actor.name, createdAt: now } };
	}

	/**
	 * Makes a checkpoint's world the current world, as a NEW version, so history stays
	 * linear and connected editors can follow. If `base` is given it must be current.
	 */
	restoreCheckpoint(ident: ProjectIdent, checkpointId: number, base: number | null, actor: Actor): RestoreResult {
		this.guard(ident);
		this.load();
		if (base !== null && base !== this.version) return { ok: false, reason: "conflict", version: this.version };
		const rows = this.sql
			.exec<{ id: number; label: string; version: number; bytes: number; created_by: string; created_at: number }>(
				"SELECT id, label, version, bytes, created_by, created_at FROM checkpoints WHERE id = ?",
				checkpointId,
			)
			.toArray();
		if (rows.length === 0) return { ok: false, reason: "not_found", version: this.version };
		const checkpoint = this.checkpointRow(rows[0] as (typeof rows)[number]);
		const json = this.readChunks(
			this.sql.exec<{ data: ArrayBuffer }>("SELECT data FROM checkpoint_chunks WHERE checkpoint_id = ? ORDER BY seq", checkpointId).toArray(),
		);
		const world = JSON.parse(json) as JsonValue;
		const previous = this.version;
		const version = previous + 1;
		this.commit(() => {
			this.sql.exec(
				"INSERT INTO ops (version, base, kind, actor, client, patch, bytes, created_at) VALUES (?, ?, 'restore', ?, ?, ?, 0, ?)",
				version,
				previous,
				actor.name,
				actor.clientId ?? null,
				JSON.stringify({ checkpoint: checkpoint.id, label: checkpoint.label, fromVersion: checkpoint.version }),
				Date.now(),
			);
			this.version = version;
			this.writeSnapshot(json);
		});
		this.world = world;
		this.broadcast(
			JSON.stringify({
				type: "restore",
				version,
				base: previous,
				checkpoint: { id: checkpoint.id, label: checkpoint.label },
				actor: { name: actor.name, clientId: actor.clientId ?? null },
			}),
		);
		this.touch(true);
		return { ok: true, version, checkpoint };
	}

	deleteCheckpoint(ident: ProjectIdent, checkpointId: number): boolean {
		this.guard(ident);
		let deleted = false;
		this.commit(() => {
			deleted = this.sql.exec("DELETE FROM checkpoints WHERE id = ? RETURNING id", checkpointId).toArray().length > 0;
			this.sql.exec("DELETE FROM checkpoint_chunks WHERE checkpoint_id = ?", checkpointId);
		});
		return deleted;
	}

	// --- chat log -------------------------------------------------------------

	appendChat(
		ident: ProjectIdent,
		entries: { role: string; content: string; model?: string | null; tokensIn?: number | null; tokensOut?: number | null }[],
	): void {
		this.guard(ident);
		const now = Date.now();
		this.commit(() => {
			for (const entry of entries) {
				this.sql.exec(
					"INSERT INTO chat (role, content, model, tokens_in, tokens_out, created_at) VALUES (?, ?, ?, ?, ?, ?)",
					entry.role,
					entry.content,
					entry.model ?? null,
					entry.tokensIn ?? null,
					entry.tokensOut ?? null,
					now,
				);
			}
			this.sql.exec("DELETE FROM chat WHERE id <= (SELECT MAX(id) FROM chat) - ?", CHAT_RETAIN);
		});
	}

	/** Newest entries first; pass the smallest id seen as `before` to page backwards. */
	listChat(ident: ProjectIdent, limit: number, before: number | null): ChatRecord[] {
		this.guard(ident);
		return this.sql
			.exec<{ id: number; role: string; content: string; model: string | null; tokens_in: number | null; tokens_out: number | null; created_at: number }>(
				"SELECT id, role, content, model, tokens_in, tokens_out, created_at FROM chat WHERE id < ? ORDER BY id DESC LIMIT ?",
				before ?? Number.MAX_SAFE_INTEGER,
				Math.min(Math.max(1, limit), 200),
			)
			.toArray()
			.map((row) => ({
				id: row.id,
				role: row.role,
				content: row.content,
				model: row.model,
				tokensIn: row.tokens_in,
				tokensOut: row.tokens_out,
				createdAt: row.created_at,
			}));
	}

	// --- lifecycle ------------------------------------------------------------

	/** Deletes everything this object stores and disconnects its editors. */
	async destroy(ident: ProjectIdent): Promise<void> {
		this.guard(ident);
		for (const socket of this.ctx.getWebSockets()) {
			try {
				socket.close(CLOSE_PROJECT_DELETED, "project deleted");
			} catch {}
		}
		await this.ctx.storage.deleteAll();
		this.ident = null;
		this.loaded = false;
		this.world = {};
		this.version = 0;
		this.snapshotVersion = 0;
		this.sizeBound = 0;
		this.opsBytesSinceSnapshot = 0;
		this.schema();
	}

	// --- live editing socket (hibernatable) -----------------------------------

	private broadcast(message: string, except?: WebSocket): void {
		for (const socket of this.ctx.getWebSockets()) {
			if (socket === except) continue;
			try {
				socket.send(message);
			} catch {
				// The peer is gone; its close event will clean up.
			}
		}
	}

	private peers(except?: WebSocket): { clientId: string; name: string }[] {
		const peers: { clientId: string; name: string }[] = [];
		for (const socket of this.ctx.getWebSockets()) {
			if (socket === except) continue;
			const attachment = socket.deserializeAttachment() as LiveAttachment | null;
			if (attachment) peers.push({ clientId: attachment.clientId, name: attachment.name });
		}
		return peers;
	}

	/**
	 * WebSocket upgrade for GET /api/projects/:id/live. Only the Worker can reach this
	 * method, after it has authenticated the caller and verified project ownership; it
	 * passes the identity in x-arcadia-* headers that it sets itself.
	 */
	override async fetch(request: Request): Promise<Response> {
		if ((request.headers.get("upgrade") ?? "").toLowerCase() !== "websocket") {
			return new Response("Expected a WebSocket upgrade", { status: 426 });
		}
		const accountId = request.headers.get("x-arcadia-account") ?? "";
		const projectId = request.headers.get("x-arcadia-project") ?? "";
		const name = decodeURIComponent(request.headers.get("x-arcadia-name") ?? "");
		const clientId = request.headers.get("x-arcadia-client") || crypto.randomUUID();
		this.guard({ accountId, projectId });
		this.load();

		const pair = new WebSocketPair();
		const client = pair[0];
		const server = pair[1];
		const offered = (request.headers.get("sec-websocket-protocol") ?? "").split(",").map((value) => value.trim());
		const headers = new Headers();
		if (offered.includes(WS_PROTOCOL)) headers.set("sec-websocket-protocol", WS_PROTOCOL);

		if (this.ctx.getWebSockets().length >= getLimits(this.env).maxLiveConnections) {
			// Accept and close with a reason: a browser cannot read the status of a refused handshake.
			server.accept();
			server.send(JSON.stringify({ type: "error", code: "too_many_connections" }));
			server.close(CLOSE_TOO_MANY, "too many connections");
			return new Response(null, { status: 101, webSocket: client, headers });
		}

		this.ctx.acceptWebSocket(server);
		const attachment: LiveAttachment = { clientId, name, joinedAt: Date.now() };
		server.serializeAttachment(attachment);
		server.send(JSON.stringify({ type: "hello", version: this.version, you: { clientId, name }, peers: this.peers(server) }));
		this.broadcast(JSON.stringify({ type: "presence", event: "join", peer: { clientId, name } }), server);
		return new Response(null, { status: 101, webSocket: client, headers });
	}

	/** Editors only send presence over the socket; document changes go through the patch route. */
	override webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): void {
		if (typeof message !== "string" || message.length > MAX_PRESENCE_BYTES) return;
		let payload: { type?: unknown; data?: unknown };
		try {
			payload = JSON.parse(message);
		} catch {
			return;
		}
		if (payload?.type !== "presence") return;
		const attachment = socket.deserializeAttachment() as LiveAttachment | null;
		if (!attachment) return;
		this.broadcast(
			JSON.stringify({ type: "presence", event: "update", peer: { clientId: attachment.clientId, name: attachment.name }, data: payload.data ?? null }),
			socket,
		);
	}

	override webSocketClose(socket: WebSocket, code: number, reason: string): void {
		const attachment = socket.deserializeAttachment() as LiveAttachment | null;
		try {
			// Safe on current compatibility dates (the runtime already replied); required on older ones.
			socket.close(code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code) ? code : 1000, reason);
		} catch {}
		if (attachment) {
			this.broadcast(JSON.stringify({ type: "presence", event: "leave", peer: { clientId: attachment.clientId, name: attachment.name } }), socket);
		}
	}

	override webSocketError(socket: WebSocket): void {
		this.webSocketClose(socket, 1011, "socket error");
	}
}
