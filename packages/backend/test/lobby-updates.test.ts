// Spec 02, AK5: a join or a lost connection is shown in the lobby at once. The slot stays occupied.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRoom, join, player, startSession, type Session } from "./support/session.js";

let session: Session;

beforeEach(async () => {
  session = await startSession();
});

afterEach(async () => {
  await session?.close();
});

describe("U5.1: Trennung markiert den Spieler, der Eintrag bleibt", () => {
  it("setzt connected auf false für den getrennten Slot 1 und lässt Slot 0 unverändert", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const ada = await session.connect("Ada");
    const ben = await session.connect("Ben");
    await join(ada, roomCode, "Ada");
    await join(ben, roomCode, "Ben");
    await display.next();
    await display.next();

    await ben.close();

    expect(await display.next()).toEqual({
      type: "lobby.updated",
      players: [player(0, "Ada"), player(1, "Ben", false)],
    });
  });
});

describe("I5.1: Beitritt wird dem Display innerhalb von 250 ms gemeldet", () => {
  it("sendet lobby.updated ereignisgesteuert, nicht im Tick", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const ada = await session.connect("Ada");

    await join(ada, roomCode, "Ada");

    expect(await display.next(250)).toEqual({
      type: "lobby.updated",
      players: [player(0, "Ada")],
    });
  });
});

describe("I5.2: Verbindungsverlust eines Controllers wird sofort gemeldet", () => {
  it("sendet nach dem Trennen von Slot 0 ein lobby.updated mit connected false für Slot 0", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const ada = await session.connect("Ada");
    const ben = await session.connect("Ben");
    await join(ada, roomCode, "Ada");
    await join(ben, roomCode, "Ben");
    await display.next();
    await display.next();

    await ada.close();

    expect(await display.next()).toEqual({
      type: "lobby.updated",
      players: [player(0, "Ada", false), player(1, "Ben")],
    });
  });
});

describe("I5.3: Nach einer Trennung wird der Slot nicht frei", () => {
  it("gibt einem neuen Handy Slot 2 statt des getrennten Slots 0", async () => {
    const display = await session.connect("Display");
    const roomCode = await createRoom(display);
    const ada = await session.connect("Ada");
    const ben = await session.connect("Ben");
    await join(ada, roomCode, "Ada");
    await join(ben, roomCode, "Ben");
    await ada.close();
    await display.next();
    await display.next();
    await display.next();

    const cem = await session.connect("Cem");
    expect(await join(cem, roomCode, "Cem")).toMatchObject({ type: "room.joined", slot: 2, name: "Cem" });
  });
});
