/** Multiplayer room routes. The room itself is the RoomDO Durable Object. */

import { json, notFound } from "../http";
import { isValidRoom } from "../ids";
import { roomStub, type AuthedContext } from "../router";
import { upgradeRequest } from "./projects";

function roomName(c: AuthedContext): string {
	const room = c.params.room ?? "";
	if (!isValidRoom(room)) throw notFound("room_not_found", "Room names are 1 to 64 characters: letters, digits, dot, dash and underscore");
	return room;
}

/** GET /api/rooms/:room/ws?max=&tick= (WebSocket). Any signed-in account may join a room by name. */
export function roomSocket(c: AuthedContext): Promise<Response> {
	return roomStub(c, roomName(c)).fetch(upgradeRequest(c, {}));
}

/** GET /api/rooms/:room */
export async function roomInfo(c: AuthedContext): Promise<Response> {
	const room = roomName(c);
	return json({ room, ...(await roomStub(c, room).info()) });
}
