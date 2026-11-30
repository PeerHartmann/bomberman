// Message handling for the setup API (story 01). Transport-independent: one JSON text in, one reply out.
import type { SetupCatalog } from "./catalog.js";
import type { RoomStore } from "./rooms.js";
import { validateRoomSettings, type RoomSettings, type SettingsReason } from "./settings.js";

export type ServerMessage =
  | {
      readonly type: "setup.options";
      readonly levels: readonly { readonly id: string; readonly name: string }[];
      readonly itemTypes: readonly { readonly id: string; readonly name: string }[];
      readonly itemCount: { readonly min: number; readonly max: number; readonly default: number };
      readonly defaultItemTypeIds: readonly string[];
    }
  | { readonly type: "room.created"; readonly roomCode: string; readonly settings: RoomSettings }
  | { readonly type: "error"; readonly code: "settings.invalid"; readonly reasons: readonly SettingsReason[] }
  | { readonly type: "error"; readonly code: "message.invalid" };

export interface BackendContext {
  readonly catalog: SetupCatalog;
  readonly rooms: RoomStore;
}

const MESSAGE_INVALID: ServerMessage = { type: "error", code: "message.invalid" };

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

// Handles one incoming text message. Rejected requests leave the room store unchanged.
export function handleClientMessage(raw: string, context: BackendContext): ServerMessage {
  let message: unknown;
  try {
    message = JSON.parse(raw);
  } catch {
    return MESSAGE_INVALID;
  }
  if (!isPlainObject(message) || typeof message["type"] !== "string") {
    return MESSAGE_INVALID;
  }

  switch (message["type"]) {
    case "setup.options.get":
      return buildOptions(context.catalog);

    case "room.create": {
      const result = validateRoomSettings(message["settings"], context.catalog);
      if (!result.ok) {
        return result.kind === "message-invalid"
          ? MESSAGE_INVALID
          : { type: "error", code: "settings.invalid", reasons: result.reasons };
      }
      const room = context.rooms.create(result.settings);
      return { type: "room.created", roomCode: room.roomCode, settings: room.settings };
    }

    default:
      return MESSAGE_INVALID;
  }
}
