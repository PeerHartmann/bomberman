// Spec 04, AK3 (L3.2): parseServerMessage accepts valid messages and ignores everything else.
// Assumed contract: api/parse.ts exports parseServerMessage(text): ServerMessage | null.
import { describe, expect, it } from "vitest";
import { loadSrc } from "./support/load";
import { JOINED, RED } from "./support/fixture";

type Parse = (text: string) => unknown;

describe("AK3: Prüfung eingehender Nachrichten", () => {
  it("L3.2: room.joined (Fixture) wird mit allen Feldern übernommen", async () => {
    const { parseServerMessage } = await loadSrc<{ parseServerMessage: Parse }>("api/parse");
    expect(parseServerMessage(JSON.stringify(JOINED))).toEqual(JOINED);
  });

  it("L3.2: error mit Code wird übernommen", async () => {
    const { parseServerMessage } = await loadSrc<{ parseServerMessage: Parse }>("api/parse");
    expect(parseServerMessage('{"type":"error","code":"room.unknown"}')).toEqual({ type: "error", code: "room.unknown" });
  });

  it("L3.2: ungültige oder fremde Nachrichten liefern null", async () => {
    const { parseServerMessage } = await loadSrc<{ parseServerMessage: Parse }>("api/parse");
    const { token: _token, ...withoutToken } = JOINED;
    const { hex: _hex, ...colorWithoutHex } = RED;
    const invalid = [
      JSON.stringify(withoutToken),
      JSON.stringify({ ...JOINED, slot: 7 }),
      JSON.stringify({ ...JOINED, color: colorWithoutHex }),
      JSON.stringify({ type: "lobby.updated", players: [] }),
      "{kaputt",
      "",
      "[]",
      "42",
    ];
    for (const text of invalid) {
      expect(parseServerMessage(text), text).toBeNull();
    }
  });
});
