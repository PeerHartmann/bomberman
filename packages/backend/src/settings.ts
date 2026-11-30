// Validation of room settings. A pure function: request plus catalog in, valid settings or reasons out.
// The backend is the only place where this rule is enforced. Clients may pre-check input but do not replace this.
import type { SetupCatalog } from "./catalog.js";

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

export type SettingsResult =
  | { readonly ok: true; readonly settings: RoomSettings }
  | { readonly ok: false; readonly kind: "message-invalid" }
  | { readonly ok: false; readonly kind: "settings-invalid"; readonly reasons: readonly SettingsReason[] };

const MESSAGE_INVALID: SettingsResult = { ok: false, kind: "message-invalid" };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Checks the form first (wrong types give message-invalid), then the content (collected as reasons).
export function validateRoomSettings(input: unknown, catalog: SetupCatalog): SettingsResult {
  if (!isPlainObject(input)) {
    return MESSAGE_INVALID;
  }

  const levelId = input["levelId"];
  const itemCount = input["itemCount"];
  const itemTypeIds = input["itemTypeIds"];

  // levelId may be absent or null (reported as level-missing), but must not have any other non-string type.
  if (levelId !== undefined && levelId !== null && typeof levelId !== "string") {
    return MESSAGE_INVALID;
  }
  if (typeof itemCount !== "number") {
    return MESSAGE_INVALID;
  }
  if (!Array.isArray(itemTypeIds) || !itemTypeIds.every((id) => typeof id === "string")) {
    return MESSAGE_INVALID;
  }

  const reasons: SettingsReason[] = [];

  if (levelId === undefined || levelId === null) {
    reasons.push({ code: "level-missing", field: "levelId" });
  } else if (!catalog.levels.some((level) => level.id === levelId)) {
    reasons.push({ code: "level-unknown", field: "levelId" });
  }

  const { min, max } = catalog.itemCount;
  if (!Number.isInteger(itemCount) || itemCount < min || itemCount > max) {
    reasons.push({ code: "itemcount-invalid", field: "itemCount" });
  }

  const requested = itemTypeIds as string[];
  const knownItemTypeIds = new Set(catalog.itemTypes.map((itemType) => itemType.id));
  if (requested.some((id) => !knownItemTypeIds.has(id))) {
    reasons.push({ code: "itemtype-unknown", field: "itemTypeIds" });
  }
  if (new Set(requested).size !== requested.length) {
    reasons.push({ code: "itemtype-duplicate", field: "itemTypeIds" });
  }

  if (reasons.length > 0) {
    return { ok: false, kind: "settings-invalid", reasons };
  }

  return {
    ok: true,
    settings: {
      levelId: levelId as string,
      itemCount: itemCount as number,
      itemTypeIds: [...requested],
    },
  };
}
