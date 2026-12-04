// Spec 04, AK2, AK3, AK6 (integration): join without token, token in room.joined, unknown room codes.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SETTINGS, SLOT_COLORS, createRoom, player, startSession, type Session } from "./support/session.js";
import { TOKEN_PATTERN, containsToken, joinNew, joinedController, rejoin } from "./support/controller.js";

let session: Session;

beforeEach(async () => {
  session = await startSession();
});

afterEach(async () => {
  await session?.close();
});

describe("AK2: Beitritt mit Namen", () => {
  it("I2.1: room.join ohne token liefert room.joined mit Ada, Slot 0, Rot und einem token", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const controller = await session.connect("Ada");

    const reply = await joinNew(controller, roomCode, "  Ada ");
    expect(reply).toEqual({
      type: "room.joined",
      slot: 0,
      name: "Ada",
      color: SLOT_COLORS[0],
      token: expect.stringMatching(TOKEN_PATTERN),
    });
  });

  it("I2.2: name als Zahl, token als Zahl, weder name noch token ergeben message.invalid ohne Zustandsänderung", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const controller = await session.connect("Ada");
    const invalid = [
      { type: "room.join", roomCode, name: 5 },
      { type: "room.join", roomCode, token: 5 },
      { type: "room.join", roomCode },
    ];
    for (const message of invalid) {
      controller.send(message);
      expect(await controller.next(), JSON.stringify(message)).toEqual({ type: "error", code: "message.invalid" });
    }
    await display.expectSilence(150);
    // State unchanged: a valid join afterwards still gets slot 0.
    const reply = await joinNew(controller, roomCode, "Ada");
    expect(reply).toMatchObject({ type: "room.joined", slot: 0 });
  });
});

describe("AK3: Token und Sichtbarkeit in der Lobby", () => {
  it("I3.1: zwei Beitritte erhalten je ein Token aus 32 Hex-Zeichen, die Tokens sind verschieden", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const ada = await session.connect("Ada");
    const ben = await session.connect("Ben");

    const first = await joinNew(ada, roomCode, "Ada");
    const second = await joinNew(ben, roomCode, "Ben");
    expect(first["token"]).toMatch(TOKEN_PATTERN);
    expect(second["token"]).toMatch(TOKEN_PATTERN);
    expect(first["token"]).not.toBe(second["token"]);
  });

  it("I3.2: weder lobby.updated noch room.created enthalten ein Token", async () => {
    const display = await session.connect("Display");
    display.send({ type: "room.create", settings: SETTINGS });
    const created = await display.next();
    const roomCode = String(created["roomCode"]);
    const seen: unknown[] = [created];

    const controller = await session.connect("Ada");
    const joined = await joinNew(controller, roomCode, "Ada");
    const token = String(joined["token"]);
    expect(token).toMatch(TOKEN_PATTERN);
    seen.push(await display.next());
    await controller.close();
    seen.push(await display.next());
    const again = await session.connect("Ada 2");
    expect(await rejoin(again, roomCode, token)).toMatchObject({ type: "room.joined" });
    seen.push(await display.next());

    for (const message of seen) {
      expect(containsToken(message, [token]), JSON.stringify(message)).toBe(false);
    }
    expect(seen[1]).toEqual({ type: "lobby.updated", players: [player(0, "Ada", true)] });
    expect(seen[2]).toEqual({ type: "lobby.updated", players: [player(0, "Ada", false)] });
    expect(seen[3]).toEqual({ type: "lobby.updated", players: [player(0, "Ada", true)] });
  });
});

describe("AK6: falscher oder abgelaufener Raumcode", () => {
  it("I6.1: unbekannter Code 9999, \"abcd\" und \"47\" ergeben room.unknown ohne lobby.updated", async () => {
    const display = await session.connect("Display");
    await createRoom(display);
    const controller = await session.connect("Ada");
    for (const code of ["9999", "abcd", "47"]) {
      expect(await joinNew(controller, code, "Ada"), code).toEqual({ type: "error", code: "room.unknown" });
    }
    await display.expectSilence(150);
  });

  it("I6.2: ein Server ohne room.create (Raum nicht im Speicher) antwortet mit room.unknown", async () => {
    const other = await startSession();
    try {
      const controller = await other.connect("Ada");
      expect(await joinNew(controller, "4711", "Ada")).toEqual({ type: "error", code: "room.unknown" });
    } finally {
      await other.close();
    }
  });

  it("I6.1: ein Wiederbeitritt mit Token in einen unbekannten Raum ergibt room.unknown", async () => {
    const { controller, token } = await joinedController(session, "Ada");
    expect(await rejoin(controller, "9999", token)).toEqual({ type: "error", code: "connection.role-taken" });
    const fresh = await session.connect("Neu");
    expect(await rejoin(fresh, "9999", token)).toEqual({ type: "error", code: "room.unknown" });
  });
});
