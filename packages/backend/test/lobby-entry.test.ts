// Spec 02, AK1: the room created by the display can be joined with the code it received.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRoom, join, startSession, type Session } from "./support/session.js";

let session: Session;

beforeEach(async () => {
  session = await startSession();
});

afterEach(async () => {
  await session?.close();
});

describe("AK1: Lobby-Einstieg über den Raumcode", () => {
  it("I1.1: der Code aus room.created ist vierstellig und führt zu einem Beitritt", async () => {
    const display = await session.connect("Display");
    const controller = await session.connect("Ada");

    const roomCode = await createRoom(display);
    expect(roomCode).toMatch(/^\d{4}$/);

    const reply = await join(controller, roomCode, "Ada");
    expect(reply).toEqual({
      type: "room.joined",
      slot: 0,
      name: "Ada",
      color: { id: "red", name: "Rot", hex: "#E53935" },
    });
  });
});
