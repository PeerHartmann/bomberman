// Spec 04, AK4 (L4.x): direction and bomb intents. Only changes are sent, nothing without an open connection.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { joinedSetup, setup, JOINED } from "./support/fixture";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

// Messages sent after the join message.
function inputs(sent: readonly { type: string }[]): unknown[] {
  return sent.filter((message) => message.type.startsWith("input."));
}

describe("AK4: Richtung und Bombe", () => {
  it("L4.1: Drücken und Loslassen von up sendet up und danach null", async () => {
    const s = await joinedSetup();
    s.controller.pressDirection("up");
    s.controller.releaseDirection("up");
    expect(inputs(s.last().sent)).toEqual([
      { type: "input.dir", dir: "up" },
      { type: "input.dir", dir: null },
    ]);
  });

  it("L4.2: up zweimal drücken ohne Loslassen sendet genau eine Nachricht", async () => {
    const s = await joinedSetup();
    s.controller.pressDirection("up");
    s.controller.pressDirection("up");
    expect(inputs(s.last().sent)).toEqual([{ type: "input.dir", dir: "up" }]);
  });

  it("L4.3: up, left drücken, left loslassen, up loslassen sendet up, left, up, null", async () => {
    const s = await joinedSetup();
    s.controller.pressDirection("up");
    s.controller.pressDirection("left");
    s.controller.releaseDirection("left");
    s.controller.releaseDirection("up");
    expect(inputs(s.last().sent)).toEqual([
      { type: "input.dir", dir: "up" },
      { type: "input.dir", dir: "left" },
      { type: "input.dir", dir: "up" },
      { type: "input.dir", dir: null },
    ]);
  });

  it("L4.4: Bombe drücken, halten, loslassen, erneut drücken sendet genau zwei input.bomb", async () => {
    const s = await joinedSetup();
    s.controller.pressBomb();
    s.controller.releaseBomb();
    s.controller.pressBomb();
    s.controller.releaseBomb();
    expect(inputs(s.last().sent)).toEqual([{ type: "input.bomb" }, { type: "input.bomb" }]);
  });

  it("L4.5: vor dem Beitritt und bei geschlossener Verbindung wird nichts gesendet", async () => {
    const s = await setup();
    s.controller.pressDirection("up");
    s.controller.pressBomb();
    expect(s.sockets).toHaveLength(0);

    const joined = await joinedSetup();
    const socket = joined.last();
    socket.drop();
    joined.controller.pressDirection("up");
    joined.controller.pressBomb();
    expect(inputs(socket.sent)).toEqual([]);
  });

  it("L4.6: gehaltene Richtung gilt bei Verbindungsverlust als losgelassen und wird nicht nachgesendet", async () => {
    const s = await joinedSetup();
    s.controller.pressDirection("up");
    const first = s.last();
    first.drop();
    expect(s.controller.getState().status).toBe("reconnecting");
    expect(s.controller.getState().direction).toBeNull();
    s.controller.pressDirection("left");
    expect(inputs(first.sent)).toEqual([{ type: "input.dir", dir: "up" }]);

    await vi.advanceTimersByTimeAsync(1000);
    const second = s.last();
    expect(second).not.toBe(first);
    second.open();
    second.receive(JOINED);
    expect(s.controller.getState().direction).toBeNull();
    expect(inputs(second.sent)).toEqual([]);

    s.controller.pressDirection("up");
    expect(inputs(second.sent)).toEqual([{ type: "input.dir", dir: "up" }]);
  });
});
