# Architektur-Regeln: Controller-Paket

Das Controller-Paket ist die Handy-Webseite, mit der Spieler ihre Figur steuern. Es ist bewusst „stumpf“: Es sendet Eingaben und Verwaltungsnachrichten, empfängt aber keinen Spielzustand. Das allgemeine Zielbild steht in der Root-`ARCHITECTURE.md`.

## 0. Auslieferung: statische Single Page Application

- Der Controller ist eine einzige statische HTML-Seite (`index.html`) mit gebündelten JS- und CSS-Dateien. Es gibt kein Server-Rendering und keine serverseitige Logik.
- Der Raumcode steckt im Hash der URL, z. B. `https://<host>/controller/#4711`. Der Hash geht nicht an den Server, daher braucht es keine Rewrite-Regeln, und die Seite funktioniert auch als reine Datei.
- Der Raumcode hat genau vier Ziffern. Ist der Hash leer oder anders aufgebaut, zeigt der Controller eine Meldung und baut keine Verbindung auf.
- Der Controller hat nur eine Ansicht. Zustände (`no-room`, `needs-name`, `joining`, `joined`, `reconnecting`, `replaced`, `error`) werden clientseitig gerendert.
- Er wird mit Vite-`base: "/controller/"` gebaut und vom Backend unter `/controller/` ausgeliefert. Die WebSocket-Adresse ist `/ws` auf dem Host der Seite.
- Das Backend liefert die gebauten Dateien als statische Dateien aus. Der Controller braucht dafür keinen eigenen Server.

## 1. Abhängigkeiten und Grenzen

- Der Controller spricht ausschließlich die API des Backends (WebSocket). Er importiert nichts aus `backend` oder `game`.
- API-Typen definiert das Backend. Der Controller bildet sie in einer eigenen Schicht ab (Anti-Corruption-Layer). Ein Backend-Wechsel betrifft dann nur diese Schicht.
- Die Logik gegenüber dem Backend (Verbindung, Session, Intents) ist von der UI getrennt. So lässt sich der Controller später durch eine native App ersetzen, die dieselbe API spricht.
- Der Controller kennt keine Spielregeln und keinen Spielzustand. Er empfängt nur Verwaltungsnachrichten: Join-Bestätigung mit Slot, Farbe und Session-Token, Fehler. Die Farbe kommt aus der Antwort, der Controller hat keine Farbliste.
- Er sendet nur `room.join` (mit Name oder mit Token), `input.dir` und `input.bomb`. Ungültige oder fremde Nachrichten (zum Beispiel `lobby.updated`) werden ignoriert.

## 2. Code-Struktur und Stack

- Vite und TypeScript, ohne Framework-Zwang. Wenige Abhängigkeiten, damit die Seite im Mobilfunk schnell lädt.
- Drei Schichten mit einseitiger Abhängigkeit: `ui` → `logic` → `api`.
  - `api/`: WebSocket-Verbindung, Nachrichten senden und empfangen, Validierung eingehender Nachrichten (`parseServerMessage`). Importiert weder `logic/` noch `ui/`.
  - `logic/`: Raumcode aus dem Hash, Session (Schlüssel `bomberman.session` in `localStorage`, Wert `{roomCode, token}`, Fehler beim Zugriff führen nie zum Absturz), Join- und Reconnect-Ablauf, Eingabezustand (Richtung, Bombe), Verbindungsstatus. Importiert nicht `ui/`.
  - `ui/`: Namensformular, Status mit Farbe, Fehlertexte, Richtungstasten, Bombenknopf. Kennt keine WebSocket-Details.
- Tests mit Vitest für `logic/` und `api/`, der WebSocket wird gemockt. UI-Tests nur bei Bedarf.

## 3. UX und Geräteverhalten

- Mobile-first mit Touch-Eingabe (D-Pad oder Joystick, Bombenknopf), großen Zielflächen, ohne Zoom, Scrollen oder Textmarkierung.
- Wake Lock gegen Display-Abschaltung, mit Fallback, wenn die API nicht verfügbar ist.
- Bei Sperren, App-Wechsel oder Verbindungsabbruch tritt der Controller automatisch mit dem gespeicherten Session-Token wieder bei. Der Verbindungsstatus ist am Handy sichtbar.
  - Wiederholung nach 1 s, 2 s, 4 s, danach alle 5 s. Bei `visibilitychange` auf `visible` wird sofort eine neue Verbindung aufgebaut und beigetreten, auch wenn die alte offen scheint. Meldungen der abgelösten Verbindung werden ignoriert.
  - Bei `session.invalid` und `room.unknown` wird die Sitzung gelöscht und nicht wiederholt. Bei `session.replaced` gibt es keine automatische Wiederholung, nur „Hier fortsetzen“.
  - Eine gespeicherte Sitzung gilt nur für denselben Raumcode wie im Hash.
- Eingaben werden nur bei Änderung gesendet. Beim Loslassen wird explizit gestoppt (Richtung `null`). Bei mehreren gedrückten Richtungen gilt die zuletzt gedrückte, noch gehaltene. Die Bombe wird pro Druck einmal gesendet. Ohne offene Verbindung wird nichts gesendet, bei Trennung gelten gehaltene Richtungen als losgelassen.
- Fehlermeldungen sind deutsche Klartexte in `ui/` mit `role="alert"`, ohne technische Codes. Ein unbekannter Code ergibt „Beitritt nicht möglich. Bitte lade die Seite neu.“ Die Texte stehen in `docs/specs/04-controller-beitritt.md`, Abschnitt 6.
- Nach dem Beitritt zeigt der Controller Bestätigung, Namen, Farbname und Farbfläche sowie Richtungstasten und Bombenknopf. Ein Startsignal gibt es noch nicht (Story 03).
- In Schritt 1 gibt es keine Vibration und keine Spielevents.

## Offene Punkte

- D-Pad oder Joystick: am echten Gerät entscheiden. Spec 04 plant vier Richtungstasten.
- Startsignal vom Backend und Verhalten vor dem Spielstart: Story 03.
- Wie der Controller die API-Typen aus dem Backend bezieht, wird beim Start von Meilenstein 1 entschieden.
