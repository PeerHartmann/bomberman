// Public entry of the backend package. Creating the backend validates the catalog and aborts on inconsistency.
import { assertValidCatalog, type SetupCatalog } from "./catalog.js";
import {
  handleClientMessage,
  releaseConnection,
  type BackendContext,
  type Connection,
  type HandleResult,
  type LobbyUpdate,
} from "./handler.js";
import { RoomStore, type RoomStoreOptions } from "./rooms.js";

export { CatalogError, assertValidCatalog, findCatalogProblems } from "./catalog.js";
export type { ItemCountBounds, ItemType, Level, SetupCatalog } from "./catalog.js";
export { PRODUCT_CATALOG } from "./product-catalog.js";
export { validateRoomSettings } from "./settings.js";
export type { RoomSettings, SettingsField, SettingsReason, SettingsReasonCode, SettingsResult } from "./settings.js";
export { RoomStore } from "./rooms.js";
export type { Room, RoomStoreOptions } from "./rooms.js";
export { MAX_PENDING_BOMBS } from "./input.js";
export type { Direction, PlayerInput } from "./input.js";
export { MAX_PLAYERS, NAME_MAX_LENGTH } from "./lobby.js";
export type { Player, PlayerColor, Slot } from "./lobby.js";
export { handleClientMessage, newConnection, releaseConnection } from "./handler.js";
export type {
  BackendContext,
  Connection,
  ErrorCode,
  HandleResult,
  LobbyUpdate,
  LobbyUpdatedMessage,
  Role,
  ServerMessage,
} from "./handler.js";

export interface Backend {
  readonly rooms: RoomStore;
  // Handles one text frame of the given connection. The connection is updated when a role is granted.
  handle(raw: string, connection: Connection): HandleResult;
  // Called once when a connection closes. Returns the lobby update for the display, if any.
  disconnect(connection: Connection): LobbyUpdate | undefined;
}

export interface BackendOptions {
  readonly catalog: SetupCatalog;
  readonly rooms?: RoomStoreOptions;
}

// Throws a CatalogError if the catalog is inconsistent. No backend exists in that case.
export function createBackend(options: BackendOptions): Backend {
  const catalog = assertValidCatalog(options.catalog);
  const rooms = new RoomStore(options.rooms);
  const context: BackendContext = { catalog, rooms };
  return {
    rooms,
    handle: (raw, connection) => handleClientMessage(raw, context, connection),
    disconnect: (connection) => releaseConnection(connection, context),
  };
}
