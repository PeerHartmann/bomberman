// Spec 04, AK6 (L6.3): error texts live in the ui layer.
// Assumed contract: ui/messages.ts exports errorText(code: string): string.
// The code "connection.failed" stands for "no connection on first join" (spec section 6).
import { describe, expect, it } from "vitest";
import { loadSrc } from "./support/load";

const FALLBACK = "Beitritt nicht möglich. Bitte lade die Seite neu.";

describe("AK6: Fehlertexte", () => {
  it("L6.3: jeder Code hat einen deutschen Text ohne Code und ohne das Wort error", async () => {
    const { errorText } = await loadSrc<{ errorText(code: string): string }>("ui/messages");
    const codes = [
      "room.unknown",
      "room.full",
      "name.invalid",
      "session.invalid",
      "session.replaced",
      "connection.failed",
      "message.invalid",
      "connection.role-taken",
      "input.not-joined",
      "x.y",
    ];
    for (const code of codes) {
      const text = errorText(code);
      expect(text.trim(), code).not.toBe("");
      expect(text, code).not.toContain(code);
      expect(text.toLowerCase(), code).not.toContain("error");
    }
  });

  it("L6.3: die Texte entsprechen der Spezifikation", async () => {
    const { errorText } = await loadSrc<{ errorText(code: string): string }>("ui/messages");
    expect(errorText("room.unknown")).toBe(
      "Raum nicht gefunden. Der Code ist falsch oder der Raum ist abgelaufen. Scanne den QR-Code am Bildschirm erneut.",
    );
    expect(errorText("room.full")).toBe("Raum ist voll. Es sind schon 4 Spieler dabei.");
    expect(errorText("name.invalid")).toBe("Bitte gib einen Namen mit 1 bis 20 Zeichen ein.");
    expect(errorText("session.invalid")).toBe("Deine Sitzung ist abgelaufen. Bitte tritt neu bei.");
    expect(errorText("session.replaced")).toBe("Du bist auf einem anderen Tab oder Gerät beigetreten.");
    expect(errorText("connection.failed")).toBe("Keine Verbindung zum Spiel. Bitte versuche es erneut.");
  });

  it("L6.3: technische und unbekannte Codes ergeben die allgemeine Meldung", async () => {
    const { errorText } = await loadSrc<{ errorText(code: string): string }>("ui/messages");
    for (const code of ["message.invalid", "connection.role-taken", "input.not-joined", "x.y"]) {
      expect(errorText(code), code).toBe(FALLBACK);
    }
  });
});
