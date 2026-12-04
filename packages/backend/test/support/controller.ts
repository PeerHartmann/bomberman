// Shared helpers for the controller join tests (spec 04, section 8).
// The wire protocol is checked over real WebSockets. Buffer state is checked on createBackend (no server needed).
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Message, Session, TestClient } from "./session.js";

export const CONTROLLER_INDEX_HTML = '<!doctype html>\n<html lang="de"><body><div id="controller"></div></body></html>\n';
export const CONTROLLER_APP_JS = 'console.log("controller");\n';

// Creates a controller directory whose content differs from the game directory of support/http.ts.
export function createControllerDist(): { readonly dir: string; readonly root: string } {
  const root = mkdtempSync(join(tmpdir(), "bomberman-controller-"));
  const dir = join(root, "controller-dist");
  mkdirSync(join(dir, "assets"), { recursive: true });
  writeFileSync(join(dir, "index.html"), CONTROLLER_INDEX_HTML);
  writeFileSync(join(dir, "assets", "app.js"), CONTROLLER_APP_JS);
  return { dir, root };
}

export const TOKEN_PATTERN = /^[0-9a-f]{32}$/;

// Sends room.join without token and returns the direct reply.
export async function joinNew(controller: TestClient, roomCode: string, name: string): Promise<Message> {
  controller.send({ type: "room.join", roomCode, name });
  return controller.next();
}

// Sends room.join with token (rejoin) and returns the direct reply.
export async function rejoin(controller: TestClient, roomCode: string, token: unknown, extra: object = {}): Promise<Message> {
  controller.send({ type: "room.join", roomCode, token, ...extra });
  return controller.next();
}

// Precondition helper: display creates a room, one controller joins. Returns everything a test needs.
export async function joinedController(
  session: Session,
  name: string,
): Promise<{ display: TestClient; roomCode: string; controller: TestClient; joined: Message; token: string }> {
  const display = await session.connect("Display");
  display.send({ type: "room.create", settings: { levelId: "lvl-a", itemCount: 5, itemTypeIds: ["item-x"] } });
  const created = await display.next();
  const roomCode = String(created["roomCode"]);
  const controller = await session.connect(name);
  const joined = await joinNew(controller, roomCode, name);
  if (joined.type !== "room.joined" || typeof joined["token"] !== "string") {
    throw new Error(`Beitritt ${name}: erwartet room.joined mit token, erhalten ${JSON.stringify(joined)}`);
  }
  await display.next(); // lobby.updated of the join
  return { display, roomCode, controller, joined, token: joined["token"] };
}

// Joins one more controller into an existing room and consumes the lobby.updated on the display.
export async function joinInto(
  session: Session,
  display: TestClient,
  roomCode: string,
  name: string,
): Promise<{ controller: TestClient; joined: Message; token: string }> {
  const controller = await session.connect(name);
  const joined = await joinNew(controller, roomCode, name);
  if (joined.type !== "room.joined" || typeof joined["token"] !== "string") {
    throw new Error(`Beitritt ${name}: erwartet room.joined mit token, erhalten ${JSON.stringify(joined)}`);
  }
  await display.next();
  return { controller, joined, token: joined["token"] };
}

// True if the value (recursively) contains the key "token" or a string equal to one of the given token values.
export function containsToken(value: unknown, tokens: readonly string[]): boolean {
  if (typeof value === "string") {
    return tokens.some((token) => value.includes(token));
  }
  if (Array.isArray(value)) {
    return value.some((entry) => containsToken(entry, tokens));
  }
  if (typeof value === "object" && value !== null) {
    return Object.entries(value).some(([key, entry]) => key === "token" || containsToken(entry, tokens));
  }
  return false;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
