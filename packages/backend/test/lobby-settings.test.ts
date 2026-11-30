// Spec 02, AK4: the settings from the setup stay unchanged while the lobby runs.
// Limit: the spec defines no read path for the room settings after room.created. Only the observable
// parts are checked here (see the test protocol).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { join, startSession, type Session } from "./support/session.js";

let session: Session;

beforeEach(async () => {
  session = await startSession();
});

afterEach(async () => {
  await session?.close();
});

describe("I4.1: Einstellungen bleiben bei Beitritt und Trennung unverändert", () => {
  it("gibt room.created mit den Einstellungen in unveränderter Reihenfolge zurück und sendet danach nur lobby.updated", async () => {
    const settings = { levelId: "lvl-b", itemCount: 7, itemTypeIds: ["item-z", "item-y"] };
    const display = await session.connect("Display");
    display.send({ type: "room.create", settings });
    const created = await display.next();
    expect(created).toEqual({ type: "room.created", roomCode: "4711", settings });

    const ada = await session.connect("Ada");
    const ben = await session.connect("Ben");
    await join(ada, "4711", "Ada");
    await join(ben, "4711", "Ben");
    await ben.close();

    // After room.created, every message is a lobby.updated. None of them restates the settings.
    for (let i = 0; i < 3; i += 1) {
      const update = await display.next();
      expect(update.type).toBe("lobby.updated");
      expect(update).not.toHaveProperty("settings");
    }
    await display.expectSilence(100);
  });
});
