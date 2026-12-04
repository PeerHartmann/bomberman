// Message handling for the backend API (stories 01 and 02). Transport-independent:
// one JSON text in, one reply out, plus an optional lobby update for the display.
import type { SetupCatalog } from "./catalog.js";
import { emptyInput, type Direction, addBomb, isDirection, resetDirection, setDirection } from "./input.js";
import { createToken } from "./session.js";
import { addPlayer, lobbySnapshot, markConnected, markDisconnected, normalizePlayerName, type Player, type PlayerColor, type Slot } from "./lobby.js";
import type { Room, RoomStore } from "./rooms.js";
import { validateRoomSettings, type RoomSettings, type SettingsReason } from "./settings.js";

export type ErrorCode =
  | "message.invalid"
  | "connection.role-taken"
  | "room.unknown"
  | "name.invalid"
  | "room.full"
  | "session.invalid"
  | "session.replaced"
  | "input.not-joined";

export interface LobbyUpdatedMessage {
  readonly type: "lobby.updated";
  readonly players: readonly Player[];
}

export type ServerMessage =
  | {
      readonly type: "setup.options";
      readonly levels: readonly { readonly id: string; readonly name: string }[];
      readonly itemTypes: readonly { readonly id: string; readonly name: string }[];
      readonly itemCount: { readonly min: number; readonly max: number; readonly default: number };
      readonly defaultItemTypeIds: readonly string[];
    }
  | { readonly type: "room.created"; readonly roomCode: string; readonly settings: RoomSettings }
  | { readonly type: "room.joined"; readonly slot: Slot; readonly name: string; readonly color: PlayerColor; readonly token: string }
  | LobbyUpdatedMessage
  | { readonly type: "error"; readonly code: "settings.invalid"; readonly reasons: readonly SettingsReason[] }
  | { readonly type: "error"; readonly code: ErrorCode };

// What a connection is allowed to do. Set once by room.create (display) or room.join (controller).
export type Role =
  | { readonly kind: "display"; readonly roomCode: string }
  | { readonly kind: "controller"; readonly roomCode: string; readonly slot: Slot };

// One per WebSocket connection. Runtime state only, never part of the API.
export interface Connection {
  role: Role | null;
}

// Message for the display of a room, sent by the server when the lobby changed.
export interface LobbyUpdate {
  readonly roomCode: string;
  readonly message: LobbyUpdatedMessage;
}

export interface HandleResult {
  // Absent for accepted input messages.
  readonly reply?: ServerMessage;
  readonly lobbyUpdate?: LobbyUpdate;
  // Connection that lost its slot to the joining connection. The transport tells it session.replaced.
  readonly replaced?: Connection;
}

export interface BackendContext {
  readonly catalog: SetupCatalog;
  readonly rooms: RoomStore;
}

const ROOM_CODE_PATTERN = /^\d{4}$/;

const MESSAGE_INVALID: ServerMessage = { type: "error", code: "message.invalid" };
const ROLE_TAKEN: ServerMessage = { type: "error", code: "connection.role-taken" };

export function newConnection(): Connection {
  return { role: null };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function buildOptions(catalog: SetupCatalog): ServerMessage {
  return {
    type: "setup.options",
    levels: catalog.levels.map(({ id, name }) => ({ id, name })),
    itemTypes: catalog.itemTypes.map(({ id, name }) => ({ id, name })),
    itemCount: { ...catalog.itemCount },
    defaultItemTypeIds: [...catalog.defaultItemTypeIds],
  };
}

function lobbyUpdateOf(room: Room): LobbyUpdate {
  return { roomCode: room.roomCode, message: { type: "lobby.updated", players: lobbySnapshot(room) } };
}

function createRoom(message: Record<string, unknown>, context: BackendContext, connection: Connection): HandleResult {
  if (connection.role !== null) {
    return { reply: ROLE_TAKEN };
  }
  const result = validateRoomSettings(message["settings"], context.catalog);
  if (!result.ok) {
    return {
      reply:
        result.kind === "message-invalid"
          ? MESSAGE_INVALID
          : { type: "error", code: "settings.invalid", reasons: result.reasons },
    };
  }
  const room = context.rooms.create(result.settings);
  connection.role = { kind: "display", roomCode: room.roomCode };
  return { reply: { type: "room.created", roomCode: room.roomCode, settings: room.settings } };
}

// Order of checks (spec 04, section 4.2): form, connection role, room, then token or name and free slot.
function joinRoom(message: Record<string, unknown>, context: BackendContext, connection: Connection): HandleResult {
  const roomCode = message["roomCode"];
  const name = message["name"];
  const token = message["token"];
  if (
    typeof roomCode !== "string" ||
    (token !== undefined && typeof token !== "string") ||
    (name !== undefined && typeof name !== "string") ||
    (token === undefined && name === undefined)
  ) {
    return { reply: MESSAGE_INVALID };
  }
  if (connection.role !== null) {
    return { reply: ROLE_TAKEN };
  }
  // A code that is not four digits counts as unknown.
  const room = ROOM_CODE_PATTERN.test(roomCode) ? context.rooms.get(roomCode) : undefined;
  if (room === undefined) {
    return { reply: { type: "error", code: "room.unknown" } };
  }
  if (typeof token === "string") {
    return rejoinRoom(room, token, connection);
  }
  const cleanName = normalizePlayerName(name as string);
  if (cleanName === null) {
    return { reply: { type: "error", code: "name.invalid" } };
  }
  const player = addPlayer(room, cleanName);
  if (player === null) {
    return { reply: { type: "error", code: "room.full" } };
  }
  const newToken = createToken();
  room.sessions.set(newToken, player.slot);
  room.inputs.set(player.slot, emptyInput());
  room.connections.set(player.slot, connection);
  connection.role = { kind: "controller", roomCode: room.roomCode, slot: player.slot };
  return {
    reply: { type: "room.joined", slot: player.slot, name: player.name, color: player.color, token: newToken },
    lobbyUpdate: lobbyUpdateOf(room),
  };
}

function rejoinRoom(room: Room, token: string, connection: Connection): HandleResult {
  const slot = room.sessions.get(token);
  if (slot === undefined) {
    return { reply: { type: "error", code: "session.invalid" } };
  }
  const previous = room.connections.get(slot);
  let replaced: Connection | undefined;
  if (previous !== undefined && previous !== connection) {
    previous.role = null;
    replaced = previous;
  }
  const player = markConnected(room, slot);
  if (player === undefined) {
    return { reply: { type: "error", code: "session.invalid" } };
  }
  room.connections.set(slot, connection);
  room.inputs.set(slot, resetDirection(room.inputs.get(slot) ?? emptyInput()));
  connection.role = { kind: "controller", roomCode: room.roomCode, slot };
  return {
    reply: { type: "room.joined", slot, name: player.name, color: player.color, token },
    lobbyUpdate: lobbyUpdateOf(room),
    ...(replaced !== undefined ? { replaced } : {}),
  };
}

// input.dir and input.bomb: form, then role controller. No reply on success.
function handleInput(
  message: Record<string, unknown>,
  context: BackendContext,
  connection: Connection,
): HandleResult | undefined {
  const isDir = message["type"] === "input.dir";
  const dir = message["dir"];
  if (isDir && dir !== null && !isDirection(dir)) {
    return { reply: MESSAGE_INVALID };
  }
  const role = connection.role;
  const room = role?.kind === "controller" ? context.rooms.get(role.roomCode) : undefined;
  if (role?.kind !== "controller" || room === undefined) {
    return { reply: { type: "error", code: "input.not-joined" } };
  }
  const current = room.inputs.get(role.slot) ?? emptyInput();
  room.inputs.set(role.slot, isDir ? setDirection(current, dir as Direction | null) : addBomb(current));
  return undefined;
}

// Handles one incoming text message. Rejected requests leave the room store and the connection unchanged.
export function handleClientMessage(raw: string, context: BackendContext, connection: Connection): HandleResult {
  let message: unknown;
  try {
    message = JSON.parse(raw);
  } catch {
    return { reply: MESSAGE_INVALID };
  }
  if (!isPlainObject(message) || typeof message["type"] !== "string") {
    return { reply: MESSAGE_INVALID };
  }

  switch (message["type"]) {
    case "setup.options.get":
      return { reply: buildOptions(context.catalog) };

    case "room.create":
      return createRoom(message, context, connection);

    case "room.join":
      return joinRoom(message, context, connection);

    case "input.dir":
    case "input.bomb":
      return handleInput(message, context, connection) ?? {};

    default:
      return { reply: MESSAGE_INVALID };
  }
}

// Called when a connection closes. A controller stays on its slot, but is marked as disconnected.
export function releaseConnection(connection: Connection, context: BackendContext): LobbyUpdate | undefined {
  const role = connection.role;
  if (role === null || role.kind !== "controller") {
    return undefined;
  }
  const room = context.rooms.get(role.roomCode);
  if (room === undefined) {
    return undefined;
  }
  if (room.connections.get(role.slot) !== connection) {
    return undefined;
  }
  room.connections.delete(role.slot);
  room.inputs.set(role.slot, resetDirection(room.inputs.get(role.slot) ?? emptyInput()));
  markDisconnected(room, role.slot);
  return lobbyUpdateOf(room);
}
