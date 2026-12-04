// Validation of incoming messages. Anything that is not a known, well-formed message gives null.
import { ROOM_JOINED, type PlayerColor, type ServerMessage } from "./types";

const MAX_SLOT = 3;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseColor(value: unknown): PlayerColor | null {
  if (!isRecord(value)) {
    return null;
  }
  const { id, name, hex } = value;
  return typeof id === "string" && typeof name === "string" && typeof hex === "string" ? { id, name, hex } : null;
}

export function parseServerMessage(text: string): ServerMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(value)) {
    return null;
  }
  if (value["type"] === "error") {
    return typeof value["code"] === "string" ? { type: "error", code: value["code"] } : null;
  }
  if (value["type"] === ROOM_JOINED) {
    const { slot, name, token } = value;
    const color = parseColor(value["color"]);
    if (
      typeof slot !== "number" ||
      !Number.isInteger(slot) ||
      slot < 0 ||
      slot > MAX_SLOT ||
      typeof name !== "string" ||
      typeof token !== "string" ||
      token === "" ||
      color === null
    ) {
      return null;
    }
    return { type: ROOM_JOINED, slot, name, color, token };
  }
  return null;
}
