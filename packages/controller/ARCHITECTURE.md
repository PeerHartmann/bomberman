# Architektur-Regeln: Controller-Paket

Das Controller-Paket ist die Handy-Webseite, mit der Spieler ihre Figur steuern. Es ist bewusst „stumpf“: Es sendet Eingaben und Verwaltungsnachrichten, empfängt aber keinen Spielzustand. Das allgemeine Zielbild steht in der Root-`ARCHITECTURE.md`.

## 0. Auslieferung: statische Single Page Application

- Der Controller ist eine einzige statische HTML-Seite (`index.html`) mit gebündelten JS- und CSS-Dateien. Es gibt kein Server-Rendering und keine serverseitige Logik.
- Der Raumcode steckt im Hash der URL, z. B. `https://<host>/controller/#ABCD`. Der Hash geht nicht an den Server, daher braucht es keine Rewrite-Regeln, und die Seite funktioniert auch als reine Datei.
- Der Controller hat nur eine Ansicht. Zustände (Beitritt, verbunden, getrennt, Fehler) werden clientseitig gerendert.
- Das Backend liefert die gebauten Dateien als statische Dateien aus. Der Controller braucht dafür keinen eigenen Server.

## 1. Abhängigkeiten und Grenzen

- Der Controller spricht ausschließlich die API des Backends (WebSocket). Er importiert nichts aus `backend` oder `game`.
- API-Typen definiert das Backend. Der Controller bildet sie in einer eigenen Schicht ab (Anti-Corruption-Layer). Ein Backend-Wechsel betrifft dann nur diese Schicht.
- Die Logik gegenüber dem Backend (Verbindung, Session, Intents) ist von der UI getrennt. So lässt sich der Controller später durch eine native App ersetzen, die dieselbe API spricht.
- Der Controller kennt keine Spielregeln und keinen Spielzustand. Er empfängt nur Verwaltungsnachrichten: Join-Bestätigung, Slot, Session-Token, Fehler.

## 2. Code-Struktur und Stack

- Vite und TypeScript, ohne Framework-Zwang. Wenige Abhängigkeiten, damit die Seite im Mobilfunk schnell lädt.
- Drei Schichten mit einseitiger Abhängigkeit: `ui` → `logic` → `api`.
  - `api/`: WebSocket-Verbindung, Nachrichten senden und empfangen, Reconnect, Validierung eingehender Nachrichten.
  - `logic/`: Session (Token in `localStorage`), Join-Ablauf, Eingabezustand (Richtung, Bombe), Verbindungsstatus.
  - `ui/`: Touch-Elemente, Anzeige von Status und Fehlern. Kennt keine WebSocket-Details.
- Tests mit Vitest für `logic/` und `api/`, der WebSocket wird gemockt. UI-Tests nur bei Bedarf.

## 3. UX und Geräteverhalten

- Mobile-first mit Touch-Eingabe (D-Pad oder Joystick, Bombenknopf), großen Zielflächen, ohne Zoom, Scrollen oder Textmarkierung.
- Wake Lock gegen Display-Abschaltung, mit Fallback, wenn die API nicht verfügbar ist.
- Bei Sperren, App-Wechsel oder Verbindungsabbruch tritt der Controller automatisch mit dem gespeicherten Session-Token wieder bei. Der Verbindungsstatus ist am Handy sichtbar.
- Eingaben werden nur bei Änderung gesendet. Beim Loslassen wird explizit gestoppt (Richtung `null`).
- In Schritt 1 gibt es keine Vibration und keine Spielevents.

## Offene Punkte

- D-Pad oder Joystick: am echten Gerät entscheiden.
- Wie der Controller die API-Typen aus dem Backend bezieht, wird beim Start von Meilenstein 1 entschieden.
