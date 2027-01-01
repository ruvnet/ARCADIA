import { evictDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { api, login, mustOpen, openSocket, unique, type Login, type TestSocket } from "./helpers";

let ann: Login;
let ben: Login;
beforeAll(async () => {
	ann = await login(unique("Ann"));
	ben = await login(unique("Ben"));
});

async function join(room: string, who: Login, query = ""): Promise<{ socket: TestSocket; welcome: any }> {
	const socket = await mustOpen(`/api/rooms/${room}/ws${query}`, who.token);
	const welcome = await socket.next((m) => m.type === "welcome");
	return { socket, welcome };
}

const info = async (room: string) => (await (await api(`/api/rooms/${room}`, { token: ann.token })).json()) as any;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("rooms: join and leave", () => {
	it("welcomes a player, tells the others, and reports who is there", async () => {
		const room = unique("lobby");
		expect(await info(room)).toMatchObject({ room, exists: false, players: 0 });

		const a = await join(room, ann);
		expect(a.welcome).toMatchObject({ type: "welcome", you: { name: ann.account.name }, config: { maxPlayers: 3, tickHz: 0 }, players: [], states: {} });
		expect(a.welcome.you.id).toMatch(/^[0-9a-f]{8}$/);

		const b = await join(room, ben);
		expect(b.welcome.players).toEqual([{ id: a.welcome.you.id, name: ann.account.name }]);
		expect(await a.socket.next((m) => m.type === "join")).toEqual({ type: "join", player: { id: b.welcome.you.id, name: ben.account.name } });
		expect(await info(room)).toMatchObject({ exists: true, players: 2, maxPlayers: 3, tickHz: 0, ticking: false });

		b.socket.close();
		expect(await a.socket.next((m) => m.type === "leave")).toEqual({ type: "leave", player: { id: b.welcome.you.id, name: ben.account.name } });
		await vi.waitFor(async () => expect((await info(room)).players).toBe(1));

		// When the last player leaves the room forgets everything, including its settings.
		a.socket.close();
		await vi.waitFor(async () => expect((await info(room)).exists).toBe(false));
		const again = await join(room, ben, "?max=2");
		expect(again.welcome).toMatchObject({ config: { maxPlayers: 2 }, players: [], states: {} });
		again.socket.close();
	});

	it("enforces the player limit chosen by the first player, within the platform ceiling", async () => {
		const room = unique("duel");
		const a = await join(room, ann, "?max=2");
		// A later player cannot change the room's settings.
		const b = await join(room, ben, "?max=50&tick=20");
		expect(b.welcome.config).toEqual({ maxPlayers: 2, tickHz: 0 });

		const third = await mustOpen(`/api/rooms/${room}/ws`, ann.token);
		expect(await third.next((m) => m.type === "error")).toEqual({ type: "error", code: "room_full", maxPlayers: 2 });
		expect(await third.waitClosed()).toMatchObject({ code: 4001 });
		expect((await info(room)).players).toBe(2);
		// A seat that frees up can be taken again.
		b.socket.close();
		await a.socket.next((m) => m.type === "leave");
		const replacement = await join(room, ben);
		expect(replacement.welcome.players).toHaveLength(1);
		a.socket.close();
		replacement.socket.close();

		// Asking for more than the ceiling (4 in the test configuration) is capped.
		const big = await join(unique("big"), ann, "?max=999&tick=999");
		expect(big.welcome.config).toEqual({ maxPlayers: 4, tickHz: 20 });
		big.socket.close();
	});

	it("needs a session, a valid name and a WebSocket upgrade", async () => {
		expect((await openSocket(`/api/rooms/${unique("r")}/ws`, null)).response.status).toBe(401);
		expect((await openSocket("/api/rooms/bad%20name!/ws", ann.token)).response.status).toBe(404);
		expect((await openSocket(`/api/rooms/${"x".repeat(65)}/ws`, ann.token)).response.status).toBe(404);
		expect((await api(`/api/rooms/${unique("r")}/ws`, { token: ann.token })).status).toBe(426);
	});
});

describe("rooms: relay", () => {
	it("relays small state messages and events to the other players only", async () => {
		const room = unique("relay");
		const a = await join(room, ann);
		const b = await join(room, ben);
		const c = await join(room, ann);
		const [idA, idB, idC] = [a.welcome.you.id, b.welcome.you.id, c.welcome.you.id];

		a.socket.send({ type: "state", data: { x: 1, y: 2, hp: 90 } });
		for (const other of [b, c]) expect(await other.socket.next((m) => m.type === "state")).toEqual({ type: "state", from: idA, data: { x: 1, y: 2, hp: 90 } });

		b.socket.send({ type: "event", data: { kind: "jump" } });
		expect(await a.socket.next((m) => m.type === "event")).toEqual({ type: "event", from: idB, data: { kind: "jump" } });
		expect(await c.socket.next((m) => m.type === "event")).toEqual({ type: "event", from: idB, data: { kind: "jump" } });

		// A targeted event reaches one player.
		c.socket.send({ type: "event", to: idA, data: "psst" });
		expect(await a.socket.next((m) => m.type === "event")).toEqual({ type: "event", from: idC, data: "psst" });

		// Round trip to make sure everything in flight has been delivered, then check nobody got an echo.
		a.socket.send({ type: "event", data: "sync" });
		await b.socket.next((m) => m.type === "event" && m.data === "sync");
		expect(a.socket.messages.filter((m) => m.type === "state")).toEqual([]);
		expect(b.socket.messages.filter((m) => m.type === "event")).toEqual([]);

		// A late joiner receives the last known state of everyone.
		const late = await join(unique("unused"), ben);
		late.socket.close();
		b.socket.close();
		await a.socket.next((m) => m.type === "leave");
		const d = await join(room, ben);
		expect(d.welcome.states).toEqual({ [idA]: { x: 1, y: 2, hp: 90 } });
		for (const { socket } of [a, c, d]) socket.close();
	});

	it("drops oversized, malformed and too frequent messages", async () => {
		const room = unique("limits");
		const a = await join(room, ann);
		const b = await join(room, ben);

		a.socket.send({ type: "state", data: "x".repeat(300) });
		expect(await a.socket.next((m) => m.type === "error")).toEqual({ type: "error", code: "message_too_large", maxBytes: 256 });
		a.socket.send("{not json");
		expect(await a.socket.next((m) => m.type === "error")).toEqual({ type: "error", code: "invalid_json" });
		a.socket.send({ type: "teleport" });
		expect(await a.socket.next((m) => m.type === "error")).toEqual({ type: "error", code: "unknown_type" });
		a.socket.socket.send(new Uint8Array([1, 2, 3]));
		expect(await a.socket.next((m) => m.type === "error")).toEqual({ type: "error", code: "text_only" });

		// 20 messages per second per player in the test configuration: a burst of 60 is cut short.
		await sleep(1100 - (Date.now() % 1000)); // start early in a fresh second
		for (let i = 0; i < 60; i++) b.socket.send({ type: "event", data: i });
		expect(await b.socket.next((m) => m.type === "error")).toEqual({ type: "error", code: "rate_limited" });
		await sleep(150);
		const relayed = a.socket.messages.filter((m) => m.type === "event");
		expect(relayed.length).toBeGreaterThan(0);
		expect(relayed.length).toBeLessThanOrEqual(40);
		expect(a.socket.messages.filter((m) => m.type === "state")).toEqual([]);
		a.socket.close();
		b.socket.close();
	});

	it("keeps players and their state across hibernation", async () => {
		const room = unique("sleepy");
		const a = await join(room, ann);
		const b = await join(room, ben);
		a.socket.send({ type: "state", data: { pos: [4, 5] } });
		await b.socket.next((m) => m.type === "state");

		await evictDurableObject(exports.RoomDO.getByName(`room:${room}`));

		// Still connected: relay works, and a newcomer learns the state that was set before.
		b.socket.send({ type: "event", data: "still here?" });
		expect(await a.socket.next((m) => m.type === "event")).toMatchObject({ from: b.welcome.you.id, data: "still here?" });
		const c = await join(room, ann);
		expect(c.welcome.players.map((p: any) => p.id).sort()).toEqual([a.welcome.you.id, b.welcome.you.id].sort());
		expect(c.welcome.states).toEqual({ [a.welcome.you.id]: { pos: [4, 5] } });
		expect(c.welcome.config).toEqual({ maxPlayers: 3, tickHz: 0 });
		for (const { socket } of [a, b, c]) socket.close();
	});
});

describe("rooms: server tick option", () => {
	it("batches state into ticks, and stops ticking when the room goes quiet", async () => {
		const room = unique("arena");
		const a = await join(room, ann, "?tick=20&max=4");
		const b = await join(room, ben);
		expect(a.welcome.config).toEqual({ maxPlayers: 4, tickHz: 20 });
		expect((await info(room)).ticking).toBe(false);

		// Several updates inside one tick interval collapse into the latest value.
		a.socket.send({ type: "state", data: { x: 1 } });
		a.socket.send({ type: "state", data: { x: 2 } });
		a.socket.send({ type: "state", data: { x: 3 } });
		b.socket.send({ type: "state", data: { x: -1 } });

		const tick = await b.socket.next((m) => m.type === "tick");
		expect(tick.seq).toBe(1);
		expect(typeof tick.t).toBe("number");
		expect(tick.states).toEqual({ [a.welcome.you.id]: { x: 3 }, [b.welcome.you.id]: { x: -1 } });
		// Everyone gets the same snapshot, including the sender; nothing is relayed immediately.
		expect((await a.socket.next((m) => m.type === "tick")).states).toEqual(tick.states);
		expect([...a.socket.messages, ...b.socket.messages].filter((m) => m.type === "state")).toEqual([]);
		expect((await info(room)).ticking).toBe(true);

		// Only players that changed are in the next tick.
		a.socket.send({ type: "state", data: { x: 4 } });
		const second = await b.socket.next((m) => m.type === "tick");
		expect(second).toMatchObject({ seq: 2, states: { [a.welcome.you.id]: { x: 4 } } });
		expect(Object.keys(second.states)).toHaveLength(1);
		expect((await a.socket.next((m) => m.type === "tick")).seq).toBe(2);

		// No input for longer than roomTickIdleMs (400 ms here): the timer stops so the object can sleep.
		await vi.waitFor(async () => expect((await info(room)).ticking).toBe(false), { timeout: 3000, interval: 100 });
		expect([...a.socket.messages, ...b.socket.messages].filter((m) => m.type === "tick")).toEqual([]);

		// The next input starts it again.
		b.socket.send({ type: "state", data: { x: 9 } });
		expect((await a.socket.next((m) => m.type === "tick")).states).toEqual({ [b.welcome.you.id]: { x: 9 } });
		expect((await info(room)).ticking).toBe(true);

		// Events are never delayed by the tick.
		a.socket.send({ type: "event", data: "fire" });
		expect(await b.socket.next((m) => m.type === "event")).toMatchObject({ data: "fire" });
		a.socket.close();
		b.socket.close();
		await vi.waitFor(async () => expect(await info(room)).toMatchObject({ exists: false, ticking: false }));
	});
});
