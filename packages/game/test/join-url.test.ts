// Spec 02, AK2 (logic level): the QR code points to the controller page with the room code in the hash.
// Pure function, no DOM.
import { describe, expect, it } from "vitest";
import { buildJoinUrl } from "../src/logic/join-url";

describe("L2: QR-URL der Lobby", () => {
  it("L2.1: baut <origin>/controller/#<Raumcode>", () => {
    expect(buildJoinUrl("https://spiel.example", "4711")).toBe("https://spiel.example/controller/#4711");
  });

  it("L2.2: behält die führende Null im Raumcode bei und übernimmt Port und IP des Origins", () => {
    expect(buildJoinUrl("http://192.168.0.20:5173", "0042")).toBe("http://192.168.0.20:5173/controller/#0042");
  });
});
