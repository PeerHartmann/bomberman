# Architektur-Regeln: Game-Paket

Das Game-Paket ist die Ansicht am gemeinsamen Bildschirm (Browser am TV oder Monitor). Es ist ein reiner Renderer: Es zeigt an, was das Backend sendet, und sendet Eingaben und Einstellungen zur Prüfung. Das allgemeine Zielbild steht in der Root-`ARCHITECTURE.md`.

## 0. Auslieferung

- Vite-Build, ausgeliefert vom Backend unter `/`.
- Der Display-Client öffnet beim Start eine WebSocket-Verbindung zum Backend.

## 1. Abhängigkeiten und Grenzen

- Das Game-Paket spricht ausschließlich die API des Backends (WebSocket).
- Es importiert nichts aus `backend`, `controller` oder `workflow`.
- Es hält eigene Typen der API-Nachrichten. Ein Backend-Wechsel betrifft dann nur die `api/`-Schicht.
- Spielregeln liegen nicht im Game-Paket. Standardwerte, Listen und Grenzen kommen vom Backend. Prüfungen im Client sind Eingabeführung und ersetzen die Prüfung im Backend nicht.

## 2. Code-Struktur

Drei Schichten mit einseitiger Abhängigkeit: `ui` → `logic` → `api`.

- `api/`: WebSocket-Verbindung, Senden und Empfangen von Nachrichten, Validierung eingehender Nachrichten.
- `logic/`: Entwurf der Einrichtung, Gating des Weiter-Buttons, Übergabe der Einstellungen an die Lobby. Ohne DOM.
- `ui/`: Einrichtungs-Screen, Lobby und Spiel als Ansichten. Kennt keine WebSocket-Details.

Tests mit Vitest. `logic/` ohne DOM. `ui/` mit jsdom und gemocktem API-Client.

## 3. Screens und Ablauf

Die Reihenfolge ist fest: **Einrichtung** (Story 01) → **Lobby** mit QR-Code (Story 02) → **Spiel** (Story 03).

Die Einrichtung ist die erste Ansicht nach dem Öffnen. Kein anderer Screen wird vorher gezeigt.

## 4. Verhalten der Einrichtung (für Nutzer)

- Die Einrichtung zeigt alle Level des Katalogs als Liste. Genau ein Level ist wählbar.
- Die Anzahl der Items wird eingestellt. Die Eingabe bleibt innerhalb der Grenzen aus dem Katalog.
- Die Item-Arten werden als Mehrfachauswahl angezeigt.
- Beim Öffnen sind Anzahl und Arten auf den Standardwerten des Katalogs. Ein Level ist nicht vorausgewählt.
- „Weiter“ ist nur aktiv, wenn ein Level gewählt ist und der Katalog geladen wurde. Ohne Level passiert beim Klick nichts.
- „Weiter“ legt den Raum mit den gewählten Einstellungen an. Die Lobby erhält Raumcode und Einstellungen, sie sind unverändert.
- Lehnt das Backend die Einstellungen ab, bleibt die Einrichtung sichtbar, die Auswahl bleibt erhalten und eine Meldung wird angezeigt.
- Ist der Katalog nicht ladbar, zeigt die Einrichtung eine Meldung, „Weiter“ bleibt gesperrt.

Details der Schnittstelle stehen in `packages/backend/ARCHITECTURE.md` und in `docs/specs/01-spiel-einrichten.md`.

## Offene Punkte

- Level-Vorschau: offen (Story 01).
- Items in Schritt 1 und Grenzen der Itemanzahl: offen (Story 01, Produktwerte).
- Leere Item-Auswahl: als erlaubt angenommen, Entscheidung offen.
- Verhalten, wenn die Verbindung während der Einrichtung abbricht: offen. Der Entwurf liegt nur im Speicher.
- Lobby-Inhalt und Umgang mit einem zweiten Raum auf derselben Verbindung: Story 02.
