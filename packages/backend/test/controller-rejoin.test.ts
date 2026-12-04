// Spec 04, AK5 (integration): rejoin with token, replaced connections, reservation without timeout.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SLOT_COLORS, createRoom, player, startSession, type Session } from "./support/session.js";
import { joinInto, joinNew, joinedController, rejoin, sleep } from "./support/controller.js";

let session: Session;

beforeEach(async () => {
  session = await startSession({ roomCodes: ["4711", "4712"] });
});

afterEach(async () => {
  await session?.close();
});

describe("AK5: automatischer Wiederbeitritt in den eigenen Slot", () => {
  it("I5.1: nach Trennung und Wiederbeitritt wechselt der Display von connected false auf true", async () => {
    const { display, roomCode, controller, token } = await joinedController(session, "Ada");
    await controller.close();
    expect(await display.next()).toEqual({ type: "lobby.updated", players: [player(0, "Ada", false)] });

    const phone = await session.connect("Ada neu");
    const reply = await rejoin(phone, roomCode, token);
    expect(reply).toEqual({ type: "room.joined", slot: 0, name: "Ada", color: SLOT_COLORS[0], token });
    expect(await display.next()).toEqual({ type: "lobby.updated", players: [player(0, "Ada", true)] });
  });

  it("I5.2: Wiederbeitritt gelingt im vollen Raum, ein fünftes Handy bekommt room.full", async () => {
    const { display, roomCode, controller: ada } = await joinedController(session, "Ada");
    await joinInto(session, display, roomCode, "Ben");
    const cem = await joinInto(session, display, roomCode, "Cem");
    await joinInto(session, display, roomCode, "Dora");
    await cem.controller.close();
    await display.next(); // slot 2 disconnected

    const back = await session.connect("Cem neu");
    expect(await rejoin(back, roomCode, cem.token)).toMatchObject({ type: "room.joined", slot: 2, name: "Cem" });
    const lobby = await display.next();
    expect((lobby["players"] as unknown[]).length).toBe(4);

    const fifth = await session.connect("Eli");
    expect(await joinNew(fifth, roomCode, "Eli")).toEqual({ type: "error", code: "room.full" });
    expect(ada).toBeDefined();
  });

  it("I5.3: ein name beim Wiederbeitritt wird ignoriert", async () => {
    const { display, roomCode, controller, token } = await joinedController(session, "Ada");
    await controller.close();
    await display.next();

    const phone = await session.connect("Ada neu");
    const reply = await rejoin(phone, roomCode, token, { name: "Zed" });
    expect(reply).toMatchObject({ type: "room.joined", name: "Ada" });
    expect(await display.next()).toEqual({ type: "lobby.updated", players: [player(0, "Ada", true)] });
  });

  it("I5.4: unbekanntes Token, leeres Token und Token aus einem anderen Raum ergeben session.invalid", async () => {
    const first = await joinedController(session, "Ada");
    // Second room on the same server (the generator hands out 4712 next).
    const otherDisplay = await session.connect("Display 2");
    const otherCode = await createRoom(otherDisplay);
    expect(otherCode).toBe("4712");

    for (const token of ["unbekannt", "", first.token]) {
      const phone = await session.connect("Handy");
      expect(await rejoin(phone, otherCode, token), `token=${JSON.stringify(token)}`).toEqual({
        type: "error",
        code: "session.invalid",
      });
    }
    await otherDisplay.expectSilence(150);
  });

  it("I5.5: Wiederbeitritt mit Token und Raumcode 9999 ergibt room.unknown", async () => {
    const { token } = await joinedController(session, "Ada");
    const phone = await session.connect("Handy");
    expect(await rejoin(phone, "9999", token)).toEqual({ type: "error", code: "room.unknown" });
  });

  it("I5.6: eine zweite Verbindung mit demselben Token ersetzt die erste", async () => {
    const { display, roomCode, controller: first, token } = await joinedController(session, "Ada");

    const second = await session.connect("Ada zweit");
    expect(await rejoin(second, roomCode, token)).toMatchObject({ type: "room.joined", slot: 0, name: "Ada" });
    expect(await first.next()).toEqual({ type: "error", code: "session.replaced" });
    await display.next(); // lobby.updated of the rejoin

    // The replaced connection has lost its role.
    first.send({ type: "input.dir", dir: "up" });
    expect(await first.next()).toEqual({ type: "error", code: "input.not-joined" });

    // Its late close must not mark the slot as disconnected.
    await first.close();
    await display.expectSilence(200);
  });

  it("I5.7: eine Verbindung mit Rolle, die room.join mit Token sendet, erhält connection.role-taken", async () => {
    const { controller, roomCode, token } = await joinedController(session, "Ada");
    expect(await rejoin(controller, roomCode, token)).toEqual({ type: "error", code: "connection.role-taken" });
  });

  it("I5.8: der Slot bleibt nach 2 Sekunden Trennung reserviert", async () => {
    const { display, roomCode, controller, token } = await joinedController(session, "Ada");
    await controller.close();
    await display.next();
    await sleep(2000);

    const phone = await session.connect("Ada neu");
    expect(await rejoin(phone, roomCode, token)).toMatchObject({ type: "room.joined", slot: 0 });
  }, 10000);

  it("I5.9: nach Trennung von Slot 0 bekommt ein neues Handy Slot 1", async () => {
    const { display, roomCode, controller } = await joinedController(session, "Ada");
    await controller.close();
    await display.next();

    const ben = await session.connect("Ben");
    expect(await joinNew(ben, roomCode, "Ben")).toMatchObject({ type: "room.joined", slot: 1, name: "Ben" });
  });
});
