// Shared test support for the lobby tests (spec 02, section 6).
// Tests talk to a real WebSocket server on a free port. Only the external protocol is checked.
//
// Assumed contract (spec 02 does not name the server entry point, see the test protocol):
//   startServer({ catalog, rooms: { generateCode }, port }) resolves to { url, close() }.
//   Every WebSocket connection is one connection with its own role (display or controller).

import type { SetupCatalog } from "../../src/catalog.js";

export const ROOM_CODE = "4711";

// Test catalog: values are test data, not product values (spec 01 and 02, section 6).
export const TEST_CATALOG: SetupCatalog = {
  levels: [
    { id: "lvl-a", name: "Level A" },
    { id: "lvl-b", name: "Level B" },
  ],
  itemTypes: [
    { id: "item-x", name: "Item X" },
    { id: "item-y", name: "Item Y" },
    { id: "item-z", name: "Item Z" },
  ],
  itemCount: { min: 1, max: 10, default: 5 },
  defaultItemTypeIds: ["item-x"],
};

export const SETTINGS = { levelId: "lvl-a", itemCount: 5, itemTypeIds: ["item-x"] };

// Colors are product values and come from the real catalog, in slot order (spec 02, section 5).
export const SLOT_COLORS = [
  { id: "red", name: "Rot", hex: "#E53935" },
  { id: "blue", name: "Blau", hex: "#1E88E5" },
  { id: "green", name: "Grün", hex: "#43A047" },
  { id: "yellow", name: "Gelb", hex: "#FDD835" },
];

export type Message = { readonly type: string; readonly [field: string]: unknown };

export interface TestClient {
  readonly label: string;
  send(message: unknown): void;
  sendRaw(text: string): void;
  next(timeoutMs?: number): Promise<Message>;
  expectSilence(durationMs: number): Promise<void>;
  close(): Promise<void>;
}

export interface Session {
  connect(label: string): Promise<TestClient>;
  close(): Promise<void>;
}

export interface SessionOptions {
  // Room codes handed out in order by the injected generator. The last one repeats.
  readonly roomCodes?: readonly string[];
}

interface StartServerOptions {
  readonly catalog: SetupCatalog;
  readonly rooms: { readonly generateCode: () => string };
  readonly port: number;
}

interface RunningServer {
  readonly url: string;
  close(): Promise<void>;
}

interface ServerModule {
  startServer(options: StartServerOptions): Promise<RunningServer>;
}

const DEFAULT_TIMEOUT_MS = 1000;
const OPEN = 1;
const CLOSED = 3;

async function loadServerModule(): Promise<ServerModule> {
  try {
    return (await import("../../src/server.js")) as ServerModule;
  } catch (cause) {
    throw new Error(
      `Der WebSocket-Server fehlt: packages/backend/src/server.ts mit startServer ist nicht vorhanden (${String(cause)}).`,
    );
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function openClient(url: string, label: string): Promise<TestClient> {
  const WebSocketCtor = globalThis.WebSocket;
  if (WebSocketCtor === undefined) {
    throw new Error("Globales WebSocket fehlt. Node 22 oder neuer wird benötigt.");
  }
  const socket = new WebSocketCtor(url);
  const queue: Message[] = [];
  let wake: (() => void) | undefined;

  socket.addEventListener("message", (event) => {
    queue.push(JSON.parse(String(event.data)) as Message);
    wake?.();
  });

  async function next(timeoutMs = DEFAULT_TIMEOUT_MS): Promise<Message> {
    const deadline = Date.now() + timeoutMs;
    while (queue.length === 0) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        throw new Error(`${label}: keine Nachricht innerhalb von ${timeoutMs} ms`);
      }
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, remaining);
        wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      wake = undefined;
    }
    return queue.shift() as Message;
  }

  const client: TestClient = {
    label,
    send(message) {
      socket.send(JSON.stringify(message));
    },
    sendRaw(text) {
      socket.send(text);
    },
    next,
    async expectSilence(durationMs) {
      await sleep(durationMs);
      if (queue.length > 0) {
        throw new Error(`${label}: unerwartete Nachricht ${JSON.stringify(queue[0])}`);
      }
    },
    close() {
      return new Promise<void>((resolve) => {
        if (socket.readyState === CLOSED) {
          resolve();
          return;
        }
        socket.addEventListener("close", () => resolve(), { once: true });
        socket.close();
      });
    },
  };

  return new Promise<TestClient>((resolve, reject) => {
    socket.addEventListener("open", () => resolve(client), { once: true });
    socket.addEventListener("error", () => reject(new Error(`${label}: Verbindung zu ${url} fehlgeschlagen`)), {
      once: true,
    });
  });
}

// Starts a server on a free port with the test catalog. close() ends all clients and the server.
export async function startSession(options: SessionOptions = {}): Promise<Session> {
  const codes = options.roomCodes ?? [ROOM_CODE];
  let attempt = 0;
  const generateCode = (): string => {
    const code = codes[Math.min(attempt, codes.length - 1)] as string;
    attempt += 1;
    return code;
  };

  const server = await (await loadServerModule()).startServer({
    catalog: TEST_CATALOG,
    rooms: { generateCode },
    port: 0,
  });

  const clients: TestClient[] = [];
  return {
    async connect(label) {
      const client = await openClient(server.url, label);
      clients.push(client);
      return client;
    },
    async close() {
      await Promise.all(clients.map((client) => client.close()));
      await server.close();
    },
  };
}

// Precondition helper: the display creates a room and returns its code.
export async function createRoom(display: TestClient, settings: unknown = SETTINGS): Promise<string> {
  display.send({ type: "room.create", settings });
  const reply = await display.next();
  if (reply.type !== "room.created" || typeof reply.roomCode !== "string") {
    throw new Error(`room.create: erwartet room.created, erhalten ${JSON.stringify(reply)}`);
  }
  return reply.roomCode;
}

// Sends room.join from a controller and returns the direct reply.
export async function join(controller: TestClient, roomCode: string, name: string): Promise<Message> {
  controller.send({ type: "room.join", roomCode, name });
  return controller.next();
}

// Expected player entry as the display receives it in lobby.updated (spec 02, section 5).
export function player(slot: number, name: string, connected = true): unknown {
  return { slot, name, color: SLOT_COLORS[slot], connected };
}
