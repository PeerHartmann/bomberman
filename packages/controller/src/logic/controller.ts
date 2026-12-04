// Join, reconnect and input logic of the controller. No DOM: connection, storage, visibility and wake lock are injected.
import { ROOM_JOINED, type ClientMessage, type Connect, type Connection, type Direction, type PlayerColor, type ServerMessage } from "../api/types";
import { clearSession, loadSession, saveSession, type StorageLike } from "./session";

export type Status = "no-room" | "needs-name" | "joining" | "joined" | "reconnecting" | "replaced" | "error";

export interface Notice {
  readonly code: string;
}

export interface ControllerState {
  readonly status: Status;
  readonly roomCode: string | null;
  readonly slot?: number;
  readonly name?: string;
  readonly color?: PlayerColor;
  readonly draftName: string;
  readonly notice: Notice | null;
  readonly direction: Direction | null;
}

export interface ControllerDeps {
  readonly roomCode: string | null;
  readonly storage?: StorageLike;
  readonly connect: Connect;
  readonly visibility: { subscribe(listener: (state: "visible" | "hidden") => void): () => void };
  readonly wakeLock?: { request(): Promise<unknown> };
}

export interface Controller {
  start(): void;
  getState(): ControllerState;
  subscribe(listener: (state: ControllerState) => void): () => void;
  submitName(name: string): void;
  resume(): void;
  pressDirection(dir: Direction): void;
  releaseDirection(dir: Direction): void;
  pressBomb(): void;
  releaseBomb(): void;
}

// Waits before reconnect attempt 1, 2 and 3. Every later attempt waits the last value.
const RETRY_DELAYS_MS: readonly number[] = [1000, 2000, 4000, 5000];

export function createController(deps: ControllerDeps): Controller {
  let state: ControllerState = {
    status: deps.roomCode === null ? "no-room" : "needs-name",
    roomCode: deps.roomCode,
    draftName: "",
    notice: null,
    direction: null,
  };
  const listeners = new Set<(value: ControllerState) => void>();
  let connection: Connection | null = null;
  // Incremented for every new or detached connection. Callbacks of older connections are ignored.
  let generation = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let attempt = 0;
  // True while the current connection joins with a token (rejoin), false for a first join with a name.
  let rejoining = false;
  let pendingName = "";
  // Token of this room in memory, used if the storage is not readable.
  let lastToken: string | null = null;
  const pressed: Direction[] = [];
  let bombHeld = false;

  function update(patch: Partial<ControllerState>): void {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener(state));
  }

  function send(message: ClientMessage): void {
    if (state.status === "joined") {
      connection?.send(message);
    }
  }

  function releaseInputs(): void {
    pressed.length = 0;
    bombHeld = false;
  }

  function cancelRetry(): void {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  // Drops the current connection. Later callbacks of it are ignored.
  function detach(): void {
    generation += 1;
    cancelRetry();
    const old = connection;
    connection = null;
    old?.close();
  }

  function requestWakeLock(): void {
    try {
      void Promise.resolve(deps.wakeLock?.request()).catch(() => undefined);
    } catch {
      // The wake lock is optional.
    }
  }

  function fail(status: Status, code: string, extra: Partial<ControllerState> = {}): void {
    detach();
    releaseInputs();
    update({ status, notice: { code }, direction: null, ...extra });
  }

  function scheduleRetry(): void {
    cancelRetry();
    const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)] as number;
    attempt += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      open(true);
    }, delay);
  }

  function handleMessage(message: ServerMessage): void {
    if (message.type === ROOM_JOINED) {
      if (state.status !== "joining" && state.status !== "reconnecting") {
        return;
      }
      attempt = 0;
      if (state.roomCode !== null) {
        saveSession(deps.storage ?? NO_STORAGE, { roomCode: state.roomCode, token: message.token });
      }
      update({
        status: "joined",
        slot: message.slot,
        name: message.name,
        color: message.color,
        notice: null,
        direction: null,
      });
      requestWakeLock();
      return;
    }
    if (message.type !== "error") {
      return;
    }
    if (message.code === "session.replaced") {
      if (state.status === "joined" || state.status === "reconnecting" || state.status === "joining") {
        fail("replaced", message.code);
      }
      return;
    }
    if (state.status !== "joining" && state.status !== "reconnecting") {
      return;
    }
    switch (message.code) {
      case "name.invalid":
        fail("needs-name", message.code, { draftName: pendingName });
        break;
      case "session.invalid":
        clearSession(deps.storage ?? NO_STORAGE);
        lastToken = null;
        fail("needs-name", message.code, { draftName: "" });
        break;
      case "room.unknown":
        if (rejoining) {
          clearSession(deps.storage ?? NO_STORAGE);
          lastToken = null;
        }
        fail("error", message.code);
        break;
      default:
        fail("error", message.code);
    }
  }

  function handleClose(): void {
    connection = null;
    if (state.status === "joined" || state.status === "reconnecting" || (state.status === "joining" && rejoining)) {
      releaseInputs();
      update({ status: "reconnecting", direction: null });
      scheduleRetry();
    } else if (state.status === "joining") {
      fail("needs-name", "connection.failed", { draftName: pendingName });
    }
  }

  // Opens a connection and sends the join message as soon as it is open.
  function open(withToken: boolean): void {
    detach();
    const roomCode = state.roomCode;
    if (roomCode === null) {
      return;
    }
    const session = withToken ? loadSession(deps.storage ?? NO_STORAGE) : null;
    // Without a readable session the token lives only in memory: keep the last known one.
    const stored = session !== null && session.roomCode === roomCode ? session.token : null;
    const token = withToken ? (stored ?? lastToken) : null;
    if (withToken && token === null) {
      fail("needs-name", "session.invalid", { draftName: "" });
      return;
    }
    rejoining = withToken;
    const mine = generation;
    const guard = <A extends unknown[]>(handler: (...args: A) => void) => (...args: A): void => {
      if (mine === generation) {
        handler(...args);
      }
    };
    const created = deps.connect({
      onOpen: guard(() => {
        const join: ClientMessage =
          token === null ? { type: "room.join", roomCode, name: pendingName } : { type: "room.join", roomCode, token };
        connection?.send(join);
      }),
      onMessage: guard((message: ServerMessage) => {
        if (message.type === ROOM_JOINED) {
          lastToken = message.token;
        }
        handleMessage(message);
      }),
      onClose: guard(handleClose),
      onError: guard(() => undefined),
    });
    // A handler may have run synchronously while connect() was still returning.
    if (mine === generation) {
      connection = created;
    } else {
      created.close();
    }
  }

  function onVisibility(visibility: "visible" | "hidden"): void {
    if (visibility !== "visible") {
      return;
    }
    const { status } = state;
    if (status === "joined" || status === "reconnecting" || (status === "joining" && rejoining)) {
      releaseInputs();
      update({ status: "reconnecting", direction: null });
      requestWakeLock();
      open(true);
    }
  }

  function currentDirection(): Direction | null {
    return pressed[pressed.length - 1] ?? null;
  }

  function sendDirectionIfChanged(previous: Direction | null): void {
    const next = currentDirection();
    if (next !== previous) {
      send({ type: "input.dir", dir: next });
      update({ direction: next });
    }
  }

  return {
    start() {
      if (state.roomCode === null) {
        return;
      }
      deps.visibility.subscribe(onVisibility);
      const session = loadSession(deps.storage ?? NO_STORAGE);
      if (session !== null && session.roomCode === state.roomCode) {
        lastToken = session.token;
        update({ status: "reconnecting" });
        open(true);
      }
    },
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    submitName(name) {
      const clean = name.trim();
      if (state.status !== "needs-name" || clean === "") {
        return;
      }
      pendingName = clean;
      update({ status: "joining", notice: null, draftName: clean });
      open(false);
    },
    resume() {
      if (state.status !== "replaced") {
        return;
      }
      update({ status: "reconnecting", notice: null });
      open(true);
    },
    pressDirection(dir) {
      if (state.status !== "joined" || pressed.includes(dir)) {
        return;
      }
      const previous = currentDirection();
      pressed.push(dir);
      sendDirectionIfChanged(previous);
    },
    releaseDirection(dir) {
      const index = pressed.indexOf(dir);
      if (index < 0) {
        return;
      }
      const previous = currentDirection();
      pressed.splice(index, 1);
      sendDirectionIfChanged(previous);
    },
    pressBomb() {
      if (state.status !== "joined" || bombHeld) {
        return;
      }
      bombHeld = true;
      send({ type: "input.bomb" });
    },
    releaseBomb() {
      bombHeld = false;
    },
  };
}

// Used when no storage is available: loads nothing, saves nothing.
const NO_STORAGE: StorageLike = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};
