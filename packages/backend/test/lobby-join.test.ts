// Spec 02, AK3: every joined player is shown with name and assigned color.
// U-level checks run over the WebSocket because the spec names no internal function (see test protocol).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SLOT_COLORS, createRoom, join, player, startSession, type Session } from "./support/session.js";

let session: Session;

beforeEach(async () => {
  session = await startSession();
});

afterEach(async () => {
  await session?.close();
});

describe("U3.1: Namensprüfung beim Beitritt (1 bis 20 Zeichen nach dem Trimmen)", () => {
  it("trimmt den Namen: \"  Ada \" wird als Ada gespeichert", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const controller = await session.connect("Ada");

    expect(await join(controller, roomCode, "  Ada ")).toEqual({
      type: "room.joined",
      slot: 0,
      name: "Ada",
      color: SLOT_COLORS[0],
    });
  });

  it("lehnt einen leeren Namen mit name.invalid ab", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const controller = await session.connect("Ada");

    expect(await join(controller, roomCode, "")).toEqual({ type: "error", code: "name.invalid" });
  });

  it("lehnt einen Namen aus nur Leerzeichen mit name.invalid ab", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const controller = await session.connect("Ada");

    expect(await join(controller, roomCode, "   ")).toEqual({ type: "error", code: "name.invalid" });
  });

  it("akzeptiert einen Namen mit genau 20 Zeichen", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const controller = await session.connect("Ada");
    const name = "abcdefghijklmnopqrst";

    expect(name).toHaveLength(20);
    expect(await join(controller, roomCode, name)).toEqual({
      type: "room.joined",
      slot: 0,
      name,
      color: SLOT_COLORS[0],
    });
  });

  it("lehnt einen Namen mit 21 Zeichen mit name.invalid ab", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const controller = await session.connect("Ada");
    const name = "abcdefghijklmnopqrstu";

    expect(name).toHaveLength(21);
    expect(await join(controller, roomCode, name)).toEqual({ type: "error", code: "name.invalid" });
  });
});

describe("U3.2: Slots 0 bis 3 bekommen die Katalogfarbe ihrer Position", () => {
  it("vergibt Slot 0 bis 3 mit vier verschiedenen Farben aus dem Katalog", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const names = ["Ada", "Ben", "Cem", "Dora"];

    const replies = [];
    for (const [index, name] of names.entries()) {
      const controller = await session.connect(name);
      replies.push(await join(controller, roomCode, name));
      expect(replies[index]).toEqual({
        type: "room.joined",
        slot: index,
        name,
        color: SLOT_COLORS[index],
      });
    }

    const hexValues = replies.map((reply) => (reply["color"] as { hex: string }).hex);
    expect(new Set(hexValues).size).toBe(4);
  });
});

describe("U3.3: Snapshot an den Display ist nach Slot sortiert und hat genau vier Felder", () => {
  it("liefert nach zwei Beitritten die Spieler nach slot sortiert mit slot, name, color, connected", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const ada = await session.connect("Ada");
    const ben = await session.connect("Ben");

    await join(ada, roomCode, "Ada");
    await display.next();
    await join(ben, roomCode, "Ben");
    const snapshot = await display.next();

    expect(snapshot).toEqual({
      type: "lobby.updated",
      players: [player(0, "Ada"), player(1, "Ben")],
    });
  });
});

describe("I3.1: Beitritt zweier Controller", () => {
  it("bestätigt Slot und Farbe je Controller und sendet dem Display zwei lobby.updated", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const ada = await session.connect("Ada");
    const ben = await session.connect("Ben");

    expect(await join(ada, roomCode, "Ada")).toEqual({
      type: "room.joined",
      slot: 0,
      name: "Ada",
      color: SLOT_COLORS[0],
    });
    expect(await display.next()).toEqual({
      type: "lobby.updated",
      players: [player(0, "Ada")],
    });

    expect(await join(ben, roomCode, "Ben")).toEqual({
      type: "room.joined",
      slot: 1,
      name: "Ben",
      color: SLOT_COLORS[1],
    });
    expect(await display.next()).toEqual({
      type: "lobby.updated",
      players: [player(0, "Ada"), player(1, "Ben")],
    });
  });
});

describe("I3.2: Unbekannter Raumcode", () => {
  it("antwortet mit room.unknown, sendet dem Display nichts und lässt den Raum unverändert", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const stranger = await session.connect("Fremd");
    const ada = await session.connect("Ada");

    expect(await join(stranger, "9999", "Fremd")).toEqual({ type: "error", code: "room.unknown" });
    await display.expectSilence(100);

    expect(await join(ada, roomCode, "Ada")).toEqual({
      type: "room.joined",
      slot: 0,
      name: "Ada",
      color: SLOT_COLORS[0],
    });
  });

  // Rule from spec 02, section 4.3 (no own ID in the test plan): a code that is not four digits is unknown.
  it("behandelt einen Code aus weniger als vier Ziffern als room.unknown", async () => {
    const display = await session.connect("Display");
    await createRoom(display);
    const controller = await session.connect("Ada");

    expect(await join(controller, "47", "Ada")).toEqual({ type: "error", code: "room.unknown" });
  });
});

describe("I3.3: Ungültiger Name beim Beitritt", () => {
  it("antwortet mit name.invalid, sendet kein lobby.updated und lässt den Raum unverändert", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const blank = await session.connect("Leer");
    const ada = await session.connect("Ada");

    expect(await join(blank, roomCode, "   ")).toEqual({ type: "error", code: "name.invalid" });
    await display.expectSilence(100);

    expect(await join(ada, roomCode, "Ada")).toEqual({
      type: "room.joined",
      slot: 0,
      name: "Ada",
      color: SLOT_COLORS[0],
    });
  });
});

describe("I3.4: Controller erhält kein Lobby-Update", () => {
  it("erhält nach room.joined keine weitere Nachricht", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const ada = await session.connect("Ada");

    expect(await join(ada, roomCode, "Ada")).toMatchObject({ type: "room.joined" });
    await ada.expectSilence(200);
  });
});
