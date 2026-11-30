// Spec 02, section 4.3 and section 4.2, rows I7.x: one role per connection, no silent replacement.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SLOT_COLORS, createRoom, join, player, startSession, type Session } from "./support/session.js";

let session: Session;

beforeEach(async () => {
  // The second room code is only handed out if a second room would be created.
  session = await startSession({ roomCodes: ["4711", "5555"] });
});

afterEach(async () => {
  await session?.close();
});

describe("I7.1: Der Display kann keinen zweiten Raum anlegen", () => {
  it("antwortet mit connection.role-taken und lässt den ersten Raum bestehen", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    expect(roomCode).toBe("4711");

    display.send({ type: "room.create", settings: { levelId: "lvl-a", itemCount: 5, itemTypeIds: [] } });
    expect(await display.next()).toEqual({ type: "error", code: "connection.role-taken" });

    const stranger = await session.connect("Fremd");
    expect(await join(stranger, "5555", "Fremd")).toEqual({ type: "error", code: "room.unknown" });

    const ada = await session.connect("Ada");
    expect(await join(ada, roomCode, "Ada")).toEqual({
      type: "room.joined",
      slot: 0,
      name: "Ada",
      color: SLOT_COLORS[0],
    });
  });
});

describe("I7.2: Ein Controller kann kein zweites Mal beitreten", () => {
  it("antwortet mit connection.role-taken, der Spieler erscheint nur einmal", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const ada = await session.connect("Ada");
    expect(await join(ada, roomCode, "Ada")).toMatchObject({ type: "room.joined", slot: 0 });
    expect(await display.next()).toEqual({ type: "lobby.updated", players: [player(0, "Ada")] });

    ada.send({ type: "room.join", roomCode, name: "Ben" });
    expect(await ada.next()).toEqual({ type: "error", code: "connection.role-taken" });
    await display.expectSilence(100);

    const cem = await session.connect("Cem");
    expect(await join(cem, roomCode, "Cem")).toMatchObject({ type: "room.joined", slot: 1 });
    expect(await display.next()).toEqual({
      type: "lobby.updated",
      players: [player(0, "Ada"), player(1, "Cem")],
    });
  });
});

describe("I7.3: Falsche Form bei room.join", () => {
  it("antwortet mit message.invalid bei roomCode als Zahl, ohne Zustandsänderung", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const controller = await session.connect("Ada");

    controller.send({ type: "room.join", roomCode: 4711, name: "Ada" });
    expect(await controller.next()).toEqual({ type: "error", code: "message.invalid" });
    await display.expectSilence(100);

    // The connection still has no role, so a valid join now succeeds in slot 0.
    expect(await join(controller, roomCode, "Ada")).toEqual({
      type: "room.joined",
      slot: 0,
      name: "Ada",
      color: SLOT_COLORS[0],
    });
  });
});
