// Validates incoming server messages. Anything that does not match the expected form is rejected (null).
import type { OptionItem, Player, PlayerColor, ServerMessage, SettingsReason } from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const PLAYER_COLOR_IDS: readonly string[] = ["red", "blue", "green", "yellow"];

function isPlayerColor(value: unknown): value is PlayerColor {
  return (
    isRecord(value) &&
    PLAYER_COLOR_IDS.includes(value["id"] as string) &&
    typeof value["name"] === "string" &&
    typeof value["hex"] === "string"
  );
}

function isPlayer(value: unknown): value is Player {
  return (
    isRecord(value) &&
    Number.isInteger(value["slot"]) &&
    (value["slot"] as number) >= 0 &&
    (value["slot"] as number) <= 3 &&
    typeof value["name"] === "string" &&
    isPlayerColor(value["color"]) &&
    typeof value["connected"] === "boolean"
  );
}

function isOptionItemList(value: unknown): value is OptionItem[] {
  return (
    Array.isArray(value) &&
    value.every((item) => isRecord(item) && typeof item["id"] === "string" && typeof item["name"] === "string")
  );
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isSettings(value: unknown): value is { levelId: string; itemCount: number; itemTypeIds: string[] } {
  return (
    isRecord(value) &&
    typeof value["levelId"] === "string" &&
    typeof value["itemCount"] === "number" &&
    isStringList(value["itemTypeIds"])
  );
}

const REASON_CODES: readonly string[] = [
  "level-missing",
  "level-unknown",
  "itemcount-invalid",
  "itemtype-unknown",
  "itemtype-duplicate",
];
const REASON_FIELDS: readonly string[] = ["levelId", "itemCount", "itemTypeIds"];

function isReasonList(value: unknown): value is SettingsReason[] {
  return (
    Array.isArray(value) &&
    value.every(
      (reason) =>
        isRecord(reason) &&
        REASON_CODES.includes(reason["code"] as string) &&
        REASON_FIELDS.includes(reason["field"] as string),
    )
  );
}

// Parses one incoming WebSocket text frame. Returns null for invalid JSON or an unexpected shape.
export function parseServerMessage(text: string): ServerMessage | null {
  let message: unknown;
  try {
    message = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(message)) {
    return null;
  }

  switch (message["type"]) {
    case "setup.options": {
      const itemCount = message["itemCount"];
      if (
        isOptionItemList(message["levels"]) &&
        isOptionItemList(message["itemTypes"]) &&
        isRecord(itemCount) &&
        typeof itemCount["min"] === "number" &&
        typeof itemCount["max"] === "number" &&
        typeof itemCount["default"] === "number" &&
        isStringList(message["defaultItemTypeIds"])
      ) {
        return {
          type: "setup.options",
          levels: message["levels"],
          itemTypes: message["itemTypes"],
          itemCount: { min: itemCount["min"], max: itemCount["max"], default: itemCount["default"] },
          defaultItemTypeIds: message["defaultItemTypeIds"],
        };
      }
      return null;
    }

    case "room.created":
      if (typeof message["roomCode"] === "string" && isSettings(message["settings"])) {
        return { type: "room.created", roomCode: message["roomCode"], settings: message["settings"] };
      }
      return null;

    case "error":
      if (message["code"] === "settings.invalid" && isReasonList(message["reasons"])) {
        return { type: "error", code: "settings.invalid", reasons: message["reasons"] as SettingsReason[] };
      }
      if (message["code"] === "message.invalid") {
        return { type: "error", code: "message.invalid" };
      }
      return null;

    case "lobby.updated": {
      const players = message["players"];
      if (Array.isArray(players) && players.every((player) => isPlayer(player))) {
        return { type: "lobby.updated", players: players as Player[] };
      }
      return null;
    }

    default:
      return null;
  }
}
