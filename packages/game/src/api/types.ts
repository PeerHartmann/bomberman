// Own copies of the setup API types. The game package must not import from the backend package,
// so these mirror the wire format documented in packages/backend/ARCHITECTURE.md. They are kept in sync by tests.

export interface OptionItem {
  readonly id: string;
  readonly name: string;
}

export interface ItemCountOptions {
  readonly min: number;
  readonly max: number;
  readonly default: number;
}

// Catalog and defaults as sent by the backend in response to setup.options.get.
export interface SetupOptions {
  readonly levels: readonly OptionItem[];
  readonly itemTypes: readonly OptionItem[];
  readonly itemCount: ItemCountOptions;
  readonly defaultItemTypeIds: readonly string[];
}

// Settings as sent with room.create. levelId is null while nothing is chosen (the client then does not send).
export interface RoomCreateRequest {
  readonly levelId: string | null;
  readonly itemCount: number;
  readonly itemTypeIds: readonly string[];
}

// Settings as stored and returned by the backend.
export interface RoomSettings {
  readonly levelId: string;
  readonly itemCount: number;
  readonly itemTypeIds: readonly string[];
}

export type SettingsField = "levelId" | "itemCount" | "itemTypeIds";

export type SettingsReasonCode =
  | "level-missing"
  | "level-unknown"
  | "itemcount-invalid"
  | "itemtype-unknown"
  | "itemtype-duplicate";

export interface SettingsReason {
  readonly code: SettingsReasonCode;
  readonly field: SettingsField;
}

// Color of a player as sent by the backend. The backend owns the catalog, the client only displays it.
export interface PlayerColor {
  readonly id: "red" | "blue" | "green" | "yellow";
  readonly name: string;
  readonly hex: string;
}

export type PlayerSlot = 0 | 1 | 2 | 3;

// One joined player. connected is false after the controller lost its connection; the entry stays.
export interface Player {
  readonly slot: PlayerSlot;
  readonly name: string;
  readonly color: PlayerColor;
  readonly connected: boolean;
}

export type ServerMessage =
  | ({ readonly type: "setup.options" } & SetupOptions)
  | { readonly type: "room.created"; readonly roomCode: string; readonly settings: RoomSettings }
  | { readonly type: "lobby.updated"; readonly players: readonly Player[] }
  | { readonly type: "error"; readonly code: "settings.invalid"; readonly reasons: readonly SettingsReason[] }
  | { readonly type: "error"; readonly code: "message.invalid" };
