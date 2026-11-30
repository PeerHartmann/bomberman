// Public entry of the backend package. Creating the backend validates the catalog and aborts on inconsistency.
import { assertValidCatalog, type SetupCatalog } from "./catalog.js";
import { handleClientMessage, type BackendContext, type ServerMessage } from "./handler.js";
import { RoomStore, type RoomStoreOptions } from "./rooms.js";

export { CatalogError, assertValidCatalog, findCatalogProblems } from "./catalog.js";
export type { ItemCountBounds, ItemType, Level, SetupCatalog } from "./catalog.js";
export { PRODUCT_CATALOG } from "./product-catalog.js";
export { validateRoomSettings } from "./settings.js";
export type { RoomSettings, SettingsField, SettingsReason, SettingsReasonCode, SettingsResult } from "./settings.js";
export { RoomStore } from "./rooms.js";
export type { Room, RoomStoreOptions } from "./rooms.js";
export { handleClientMessage } from "./handler.js";
export type { BackendContext, ServerMessage } from "./handler.js";

export interface Backend {
  readonly rooms: RoomStore;
  handle(raw: string): ServerMessage;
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
    handle: (raw: string) => handleClientMessage(raw, context),
  };
}
