// User-facing texts. The backend only sends codes, the wording lives here.
export const NO_ROOM_TEXT = "Raumcode fehlt oder ist ungültig. Scanne den QR-Code am Bildschirm erneut.";
export const RECONNECTING_TEXT = "Verbindung getrennt, verbinde neu …";

const GENERIC_TEXT = "Beitritt nicht möglich. Bitte lade die Seite neu.";

const TEXTS: Readonly<Record<string, string>> = {
  "room.unknown":
    "Raum nicht gefunden. Der Code ist falsch oder der Raum ist abgelaufen. Scanne den QR-Code am Bildschirm erneut.",
  "room.full": "Raum ist voll. Es sind schon 4 Spieler dabei.",
  "name.invalid": "Bitte gib einen Namen mit 1 bis 20 Zeichen ein.",
  "session.invalid": "Deine Sitzung ist abgelaufen. Bitte tritt neu bei.",
  "session.replaced": "Du bist auf einem anderen Tab oder Gerät beigetreten.",
  "connection.failed": "Keine Verbindung zum Spiel. Bitte versuche es erneut.",
};

// Technical and unknown codes give the generic text, never the code itself.
export function errorText(code: string): string {
  return TEXTS[code] ?? GENERIC_TEXT;
}
