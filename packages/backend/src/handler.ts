// Message handling for the backend API (stories 01 and 02). Transport-independent:
// one JSON text in, one reply out, plus an optional lobby update for the display.
import type { SetupCatalog } from "./catalog.js";
import { addPlayer, lobbySnapshot, markDisconnected, normalizePlayerName, type Player, type PlayerColor, type Slot } from "./lobby.js";
import type { Room, RoomStore } from "./rooms.js";
import { validateRoomSettings, type RoomSettings, type SettingsReason } from "./settings.js";

export type ErrorCode =
  | "message.invalid"
  | "connection.role-taken"
  | "room.unknown"
  | "name.invalid"
  | "room.full";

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
  | { readonly type: "room.joined"; readonly slot: Slot; readonly name: string; readonly color: PlayerColor }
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
  readonly reply: ServerMessage;
  readonly lobbyUpdate?: LobbyUpdate;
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

// Order of checks (spec 02, section 4.3): form, connection role, room, name, free slot.
function joinRoom(message: Record<string, unknown>, context: BackendContext, connection: Connection): HandleResult {
  const roomCode = message["roomCode"];
  const name = message["name"];
  if (typeof roomCode !== "string" || typeof name !== "string") {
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
  const cleanName = normalizePlayerName(name);
  if (cleanName === null) {
    return { reply: { type: "error", code: "name.invalid" } };
  }
  const player = addPlayer(room, cleanName);
  if (player === null) {
    return { reply: { type: "error", code: "room.full" } };
  }
  connection.role = { kind: "controller", roomCode: room.roomCode, slot: player.slot };
  return {
    reply: { type: "room.joined", slot: player.slot, name: player.name, color: player.color },
    lobbyUpdate: lobbyUpdateOf(room),
  };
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
  markDisconnected(room, role.slot);
  return lobbyUpdateOf(room);
}
