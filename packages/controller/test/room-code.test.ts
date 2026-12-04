// Spec 04, AK1 (L1.1, L1.2): room code from the URL hash. Without a valid code no connection is opened.
// Assumed contract: logic/room-code.ts exports parseRoomCode(hash): string | null.
import { describe, expect, it } from "vitest";
import { loadSrc } from "./support/load";
import { setup } from "./support/fixture";

describe("AK1: Raumcode aus dem Hash", () => {
  it("L1.1: vier Ziffern ergeben den Code, alles andere ergibt null", async () => {
    const { parseRoomCode } = await loadSrc<{ parseRoomCode(hash: string): string | null }>("logic/room-code");
    expect(parseRoomCode("#4711")).toBe("4711");
    expect(parseRoomCode("#0042")).toBe("0042");
    for (const hash of ["", "#12", "#ABCD", "#47111", "#4711x"]) {
      expect(parseRoomCode(hash), hash).toBeNull();
    }
  });

  it("L1.2: ohne gültigen Raumcode ist der Zustand no-room und es wird keine Verbindung aufgebaut", async () => {
    const s = await setup({ roomCode: null });
    expect(s.controller.getState().status).toBe("no-room");
    expect(s.sockets).toHaveLength(0);
    s.controller.submitName("Ada");
    expect(s.sockets).toHaveLength(0);
  });
});
