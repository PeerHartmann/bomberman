// Spec 04, AK4 (I4.1 to I4.6 state checks) and AK3 (U3.1): input buffer per slot and token generation.
// Assumed contract (spec 04 names no internal modules, see the test protocol):
//   src/session.ts: createToken(): string
//   src/input.ts:   MAX_PENDING_BOMBS, setDirection(input, dir), addBomb(input), resetDirection(input) -> new PlayerInput
//   Room.inputs: Map<Slot, PlayerInput>, Room.sessions: Map<token, Slot>
import { describe, expect, it } from "vitest";
import { createBackend, newConnection, type Backend, type Connection } from "../src/index.js";
import { TEST_CATALOG, SETTINGS } from "./support/session.js";
import { TOKEN_PATTERN } from "./support/controller.js";

interface PlayerInput {
  readonly dir: string | null;
  readonly pendingBombs: number;
}

async function loadModule<T>(source: string, what: string): Promise<T> {
  try {
    return (await import(source)) as T;
  } catch (cause) {
    throw new Error(`${source} mit ${what} fehlt (${String(cause)})`);
  }
}

function setup(): { backend: Backend; display: Connection; roomCode: string } {
  const backend = createBackend({ catalog: TEST_CATALOG, rooms: { generateCode: () => "4711" } });
  const display = newConnection();
  backend.handle(JSON.stringify({ type: "room.create", settings: SETTINGS }), display);
  return { backend, display, roomCode: "4711" };
}

function send(backend: Backend, connection: Connection, message: unknown): { type: string; [key: string]: unknown } {
  return backend.handle(JSON.stringify(message), connection).reply as { type: string; [key: string]: unknown };
}

function join(backend: Backend, roomCode: string, name: string): Connection {
  const connection = newConnection();
  const reply = send(backend, connection, { type: "room.join", roomCode, name });
  if (reply.type !== "room.joined") {
    throw new Error(`Beitritt ${name} fehlgeschlagen: ${JSON.stringify(reply)}`);
  }
  return connection;
}

// Reads the input of a slot. Accepts a Map or a plain object/array as container (shape is an assumption).
function inputOf(backend: Backend, roomCode: string, slot: number): PlayerInput | undefined {
  const room = backend.rooms.get(roomCode) as unknown as { inputs?: unknown } | undefined;
  const inputs = room?.inputs;
  if (inputs instanceof Map) {
    return inputs.get(slot) as PlayerInput | undefined;
  }
  return (inputs as Record<number, PlayerInput> | undefined)?.[slot];
}

describe("AK3: Token-Erzeugung", () => {
  it("U3.1: 1000 Tokens sind verschieden und haben 32 Hex-Zeichen", async () => {
    const { createToken } = await loadModule<{ createToken: () => string }>("../src/session.js", "createToken");
    const tokens = new Set<string>();
    for (let index = 0; index < 1000; index += 1) {
      const token = createToken();
      expect(token).toMatch(TOKEN_PATTERN);
      tokens.add(token);
    }
    expect(tokens.size).toBe(1000);
  });
});

describe("AK4: Eingabepuffer je Slot (Zustand im Raum)", () => {
  it("I4.1: der Puffer von Slot 0 startet mit { dir: null, pendingBombs: 0 }, dann left, dann null", () => {
    const { backend, roomCode } = setup();
    const ada = join(backend, roomCode, "Ada");
    expect(inputOf(backend, roomCode, 0)).toEqual({ dir: null, pendingBombs: 0 });

    send(backend, ada, { type: "input.dir", dir: "left" });
    expect(inputOf(backend, roomCode, 0)?.dir).toBe("left");
    send(backend, ada, { type: "input.dir", dir: null });
    expect(inputOf(backend, roomCode, 0)?.dir).toBeNull();
  });

  it("I4.2: fünf Bomben füllen den Puffer bis 3, weitere werden verworfen", () => {
    const { backend, roomCode } = setup();
    const ada = join(backend, roomCode, "Ada");
    const seen: number[] = [];
    for (let index = 0; index < 5; index += 1) {
      send(backend, ada, { type: "input.bomb" });
      seen.push(inputOf(backend, roomCode, 0)?.pendingBombs ?? -1);
    }
    expect(seen).toEqual([1, 2, 3, 3, 3]);
  });

  it("I4.3: ungültiges dir lässt den Puffer unverändert", () => {
    const { backend, roomCode } = setup();
    const ada = join(backend, roomCode, "Ada");
    send(backend, ada, { type: "input.dir", dir: "up" });
    for (const message of [{ type: "input.dir", dir: "diagonal" }, { type: "input.dir", dir: 1 }, { type: "input.dir" }]) {
      expect(send(backend, ada, message)).toEqual({ type: "error", code: "message.invalid" });
    }
    expect(inputOf(backend, roomCode, 0)).toEqual({ dir: "up", pendingBombs: 0 });
  });

  it("I4.4: input.* ohne Rolle und vom Display verändern keinen Puffer", () => {
    const { backend, display, roomCode } = setup();
    join(backend, roomCode, "Ada");
    for (const connection of [newConnection(), display]) {
      expect(send(backend, connection, { type: "input.dir", dir: "up" })).toEqual({ type: "error", code: "input.not-joined" });
      expect(send(backend, connection, { type: "input.bomb" })).toEqual({ type: "error", code: "input.not-joined" });
    }
    expect(inputOf(backend, roomCode, 0)).toEqual({ dir: null, pendingBombs: 0 });
  });

  it("I4.5: die Puffer der Slots sind unabhängig", () => {
    const { backend, roomCode } = setup();
    const ada = join(backend, roomCode, "Ada");
    const ben = join(backend, roomCode, "Ben");
    send(backend, ada, { type: "input.dir", dir: "up" });
    send(backend, ben, { type: "input.dir", dir: "down" });
    send(backend, ben, { type: "input.bomb" });
    expect(inputOf(backend, roomCode, 0)).toEqual({ dir: "up", pendingBombs: 0 });
    expect(inputOf(backend, roomCode, 1)).toEqual({ dir: "down", pendingBombs: 1 });
  });

  it("I4.6: bei Trennung wird die Richtung null, die wartende Bombe bleibt, der Spieler ist getrennt", () => {
    const { backend, roomCode } = setup();
    const ada = join(backend, roomCode, "Ada");
    send(backend, ada, { type: "input.dir", dir: "up" });
    send(backend, ada, { type: "input.bomb" });

    const update = backend.disconnect(ada);
    expect(inputOf(backend, roomCode, 0)).toEqual({ dir: null, pendingBombs: 1 });
    expect(update?.message.players[0]).toMatchObject({ slot: 0, connected: false });
  });

  it("I4.6 (Wiederbeitritt): nach dem Wiederbeitritt ist die Richtung des Slots null", () => {
    const { backend, roomCode } = setup();
    const first = newConnection();
    const joined = send(backend, first, { type: "room.join", roomCode, name: "Ada" });
    send(backend, first, { type: "input.dir", dir: "up" });
    backend.disconnect(first);

    const second = newConnection();
    const reply = send(backend, second, { type: "room.join", roomCode, token: joined["token"] });
    expect(reply).toMatchObject({ type: "room.joined", slot: 0 });
    expect(inputOf(backend, roomCode, 0)?.dir).toBeNull();
  });
});

describe("AK4: reine Puffer-Funktionen", () => {
  it("U4.1: Richtung setzen, Bombe mit Obergrenze 3 hinzufügen, Richtung zurücksetzen", async () => {
    const input = await loadModule<{
      MAX_PENDING_BOMBS: number;
      setDirection: (value: PlayerInput, dir: string | null) => PlayerInput;
      addBomb: (value: PlayerInput) => PlayerInput;
      resetDirection: (value: PlayerInput) => PlayerInput;
    }>("../src/input.js", "MAX_PENDING_BOMBS, setDirection, addBomb und resetDirection");
    expect(input.MAX_PENDING_BOMBS).toBe(3);

    let state: PlayerInput = { dir: null, pendingBombs: 0 };
    state = input.setDirection(state, "left");
    expect(state).toEqual({ dir: "left", pendingBombs: 0 });
    state = input.setDirection(state, null);
    expect(state.dir).toBeNull();

    const counts: number[] = [];
    for (let index = 0; index < 5; index += 1) {
      state = input.addBomb(state);
      counts.push(state.pendingBombs);
    }
    expect(counts).toEqual([1, 2, 3, 3, 3]);

    state = input.setDirection(state, "up");
    expect(input.resetDirection(state)).toEqual({ dir: null, pendingBombs: 3 });
  });
});
