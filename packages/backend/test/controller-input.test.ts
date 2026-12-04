// Spec 04, AK4: input.dir and input.bomb (wire level over real WebSockets).
// Buffer state is checked in controller-input-buffer.test.ts on createBackend.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startSession, type Session } from "./support/session.js";
import { joinInto, joinedController } from "./support/controller.js";

let session: Session;

beforeEach(async () => {
  session = await startSession();
});

afterEach(async () => {
  await session?.close();
});

describe("AK4: Eingaben über die Verbindung", () => {
  it("I4.1: gültige input.dir und input.bomb bekommen keine Antwort", async () => {
    const { controller } = await joinedController(session, "Ada");
    controller.send({ type: "input.dir", dir: "left" });
    controller.send({ type: "input.dir", dir: null });
    controller.send({ type: "input.bomb" });
    await controller.expectSilence(150);
  });

  it("I4.3: ungültiges dir (diagonal, 1, fehlend) ergibt message.invalid", async () => {
    const { controller } = await joinedController(session, "Ada");
    const invalid = [{ type: "input.dir", dir: "diagonal" }, { type: "input.dir", dir: 1 }, { type: "input.dir" }];
    for (const message of invalid) {
      controller.send(message);
      expect(await controller.next(), JSON.stringify(message)).toEqual({ type: "error", code: "message.invalid" });
    }
  });

  it("I4.4: input.* ohne Rolle und vom Display ergibt input.not-joined", async () => {
    const { display } = await joinedController(session, "Ada");
    const noRole = await session.connect("Ohne Rolle");
    for (const client of [noRole, display]) {
      for (const message of [{ type: "input.dir", dir: "up" }, { type: "input.bomb" }]) {
        client.send(message);
        expect(await client.next(), `${client.label} ${message.type}`).toEqual({ type: "error", code: "input.not-joined" });
      }
    }
  });

  it("I4.7: Eingaben von Ada erzeugen keine Nachricht an den Display", async () => {
    const { display, controller } = await joinedController(session, "Ada");
    controller.send({ type: "input.dir", dir: "up" });
    controller.send({ type: "input.bomb" });
    controller.send({ type: "input.dir", dir: null });
    await display.expectSilence(200);
  });

  it("I4.5: zwei Controller senden Eingaben, beide bleiben ohne Antwort", async () => {
    const { display, roomCode, controller: ada } = await joinedController(session, "Ada");
    const ben = await joinInto(session, display, roomCode, "Ben");
    ada.send({ type: "input.dir", dir: "up" });
    ben.controller.send({ type: "input.dir", dir: "down" });
    ben.controller.send({ type: "input.bomb" });
    await ada.expectSilence(100);
    await ben.controller.expectSilence(100);
  });
});
