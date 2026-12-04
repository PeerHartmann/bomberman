// Fakes for the controller logic tests (spec 04, section 8, test fixtures).
// Assumed contract (spec 04 names no function signatures, see the test protocol):
//   logic/controller.ts: createController(deps) -> Controller
//   deps = { roomCode: string | null, storage?: StorageLike, connect(handlers) -> Connection,
//            visibility: { subscribe(listener: (state: "visible" | "hidden") => void): () => void },
//            wakeLock?: { request(): Promise<unknown> } }
//   Connection = { send(message), close() }. handlers = { onOpen, onMessage(parsed ServerMessage), onClose, onError }.
import { vi } from "vitest";
import { loadSrc } from "./load";

export const ROOM_CODE = "4711";
export const TOKEN = "T-ada";
export const RED = { id: "red", name: "Rot", hex: "#E53935" };
export const JOINED = { type: "room.joined", slot: 0, name: "Ada", color: RED, token: TOKEN };
export const SESSION_KEY = "bomberman.session";

export type Dir = "up" | "down" | "left" | "right";
export type ClientMessage = { readonly type: string; readonly [field: string]: unknown };

export interface Handlers {
  onOpen(): void;
  onMessage(message: unknown): void;
  onClose(): void;
  onError(): void;
}

export interface FakeSocket {
  readonly handlers: Handlers;
  readonly sent: ClientMessage[];
  closed: boolean;
  open(): void;
  receive(message: unknown): void;
  drop(): void;
  fail(): void;
}

export interface ControllerState {
  readonly status: string;
  readonly roomCode: string | null;
  readonly slot?: number;
  readonly name?: string;
  readonly color?: { id: string; name: string; hex: string };
  readonly draftName: string;
  readonly notice: { readonly code: string } | null;
  readonly direction: Dir | null;
}

export interface Controller {
  start(): void;
  getState(): ControllerState;
  subscribe(listener: (state: ControllerState) => void): () => void;
  submitName(name: string): void;
  resume(): void;
  pressDirection(dir: Dir): void;
  releaseDirection(dir: Dir): void;
  pressBomb(): void;
  releaseBomb(): void;
}

export interface FakeStorage {
  readonly data: Map<string, string>;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function fakeStorage(initial: Record<string, string> = {}): FakeStorage {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

export function throwingStorage(): FakeStorage {
  const fail = (): never => {
    throw new Error("Speicher nicht verfügbar");
  };
  return { data: new Map(), getItem: fail, setItem: fail, removeItem: fail };
}

export interface Setup {
  readonly controller: Controller;
  readonly sockets: FakeSocket[];
  readonly storage: FakeStorage;
  readonly wakeLock: { request: ReturnType<typeof vi.fn> };
  setVisibility(state: "visible" | "hidden"): void;
  // The newest socket.
  last(): FakeSocket;
}

export interface SetupOptions {
  readonly roomCode?: string | null;
  readonly storage?: FakeStorage;
  readonly wakeLock?: { request: ReturnType<typeof vi.fn> } | null;
}

// Builds a controller with fake dependencies and calls start().
export async function setup(options: SetupOptions = {}): Promise<Setup> {
  const { createController } = await loadSrc<{ createController(deps: unknown): Controller }>("logic/controller");
  const sockets: FakeSocket[] = [];
  const storage = options.storage ?? fakeStorage();
  const listeners = new Set<(state: "visible" | "hidden") => void>();
  const wakeLock = options.wakeLock === undefined ? { request: vi.fn(async () => undefined) } : options.wakeLock;

  const connect = (handlers: Handlers): { send(message: ClientMessage): void; close(): void } => {
    const socket: FakeSocket = {
      handlers,
      sent: [],
      closed: false,
      open: () => handlers.onOpen(),
      receive: (message) => handlers.onMessage(message),
      drop: () => handlers.onClose(),
      fail: () => {
        handlers.onError();
        handlers.onClose();
      },
    };
    sockets.push(socket);
    return {
      send: (message) => void socket.sent.push(message),
      close: () => {
        socket.closed = true;
      },
    };
  };

  const controller = createController({
    roomCode: options.roomCode === undefined ? ROOM_CODE : options.roomCode,
    storage,
    connect,
    visibility: {
      subscribe(listener: (state: "visible" | "hidden") => void) {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
    },
    ...(wakeLock === null ? {} : { wakeLock }),
  });
  controller.start();
  return {
    controller,
    sockets,
    storage,
    wakeLock: wakeLock ?? { request: vi.fn() },
    setVisibility: (state) => listeners.forEach((listener) => listener(state)),
    last: () => sockets[sockets.length - 1] as FakeSocket,
  };
}

// Precondition: first join with the name "Ada" succeeded (state joined, one open socket).
export async function joinedSetup(options: SetupOptions = {}): Promise<Setup> {
  const s = await setup(options);
  s.controller.submitName("Ada");
  s.last().open();
  s.last().receive(JOINED);
  return s;
}
