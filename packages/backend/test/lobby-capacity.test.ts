// Spec 02, AK6: at most four players can join. A fifth controller gets room.full.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SLOT_COLORS, createRoom, join, player, startSession, type Session } from "./support/session.js";

let session: Session;

beforeEach(async () => {
  session = await startSession();
});

afterEach(async () => {
  await session?.close();
});

describe("U6.1: Slotvergabe bei drei und vier belegten Slots", () => {
  it("vergibt bei drei belegten Slots den Slot 3, das fünfte Handy bekommt room.full", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    for (const name of ["Ada", "Ben", "Cem"]) {
      const controller = await session.connect(name);
      await join(controller, roomCode, name);
    }

    const dora = await session.connect("Dora");
    expect(await join(dora, roomCode, "Dora")).toEqual({
      type: "room.joined",
      slot: 3,
      name: "Dora",
      color: SLOT_COLORS[3],
    });

    const eli = await session.connect("Eli");
    expect(await join(eli, roomCode, "Eli")).toEqual({ type: "error", code: "room.full" });
  });
});

describe("I6.1: Fünf Handys, das fünfte wird abgewiesen", () => {
  it("vergibt Slot 0 bis 3 mit vier Farben und weist das fünfte Handy mit room.full ab", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const names = ["Ada", "Ben", "Cem", "Dora"];
    for (const [index, name] of names.entries()) {
      const controller = await session.connect(name);
      expect(await join(controller, roomCode, name)).toEqual({
        type: "room.joined",
        slot: index,
        name,
        color: SLOT_COLORS[index],
      });
    }
    // Drain the four lobby.updated messages, the last one must hold four players.
    let lastUpdate = await display.next();
    for (let i = 1; i < names.length; i += 1) {
      lastUpdate = await display.next();
    }
    expect(lastUpdate).toEqual({
      type: "lobby.updated",
      players: names.map((name, index) => player(index, name)),
    });

    const eli = await session.connect("Eli");
    expect(await join(eli, roomCode, "Eli")).toEqual({ type: "error", code: "room.full" });
    await display.expectSilence(100);
  });
});

describe("I6.2: Ein getrennter Slot zählt weiter gegen die Kapazität", () => {
  it("weist ein fünftes Handy mit room.full ab, obwohl Slot 1 nur getrennt ist", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const names = ["Ada", "Ben", "Cem", "Dora"];
    const controllers = [];
    for (const name of names) {
      const controller = await session.connect(name);
      controllers.push(controller);
      await join(controller, roomCode, name);
    }
    for (let i = 0; i < names.length; i += 1) {
      await display.next();
    }

    await controllers[1]?.close();
    expect(await display.next()).toEqual({
      type: "lobby.updated",
      players: [player(0, "Ada"), player(1, "Ben", false), player(2, "Cem"), player(3, "Dora")],
    });

    const eli = await session.connect("Eli");
    expect(await join(eli, roomCode, "Eli")).toEqual({ type: "error", code: "room.full" });
  });
});
