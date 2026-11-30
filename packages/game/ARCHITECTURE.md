# Architektur-Regeln: Game-Paket

Das Game-Paket ist die Ansicht am gemeinsamen Bildschirm (Browser am TV oder Monitor). Es ist ein reiner Renderer: Es zeigt an, was das Backend sendet, und sendet Eingaben und Einstellungen zur Prüfung. Das allgemeine Zielbild steht in der Root-`ARCHITECTURE.md`.

## 0. Auslieferung

- Vite-Build, ausgeliefert vom Backend unter `/`. Im lokalen Container liegt der Build im Image des Backends (Story 05).
- Der Display-Client öffnet beim Start eine WebSocket-Verbindung zum Backend unter `/ws` auf derselben Adresse wie die Seite. Das Protokoll folgt der Seite: `ws:` bei `http:`, `wss:` bei `https:` (`logic/socket-url.ts`).
- Die Entwicklung über Vite leitet `/ws` an das Backend weiter. Standard: `ws://localhost:8080`.

## 1. Abhängigkeiten und Grenzen

- Das Game-Paket spricht ausschließlich die API des Backends (WebSocket).
- Es importiert nichts aus `backend`, `controller` oder `workflow`.
- Es hält eigene Typen der API-Nachrichten. Ein Backend-Wechsel betrifft dann nur die `api/`-Schicht.
- Spielregeln liegen nicht im Game-Paket. Standardwerte, Listen und Grenzen kommen vom Backend. Prüfungen im Client sind Eingabeführung und ersetzen die Prüfung im Backend nicht.
- Externe Bibliothek für die QR-Erzeugung: `qrcode`. Sie steht nur in diesem Paket und wird nur in `ui/` importiert.

## 2. Code-Struktur

Drei Schichten mit einseitiger Abhängigkeit: `ui` → `logic` → `api`.

- `api/`: WebSocket-Verbindung, Senden und Empfangen von Nachrichten, Validierung eingehender Nachrichten.
- `logic/`: Entwurf der Einrichtung, Gating des Weiter-Buttons, Übergabe der Einstellungen an die Lobby, QR-URL (`buildJoinUrl(origin, roomCode)`), WebSocket-Adresse (`buildSocketUrl(location)`). Ohne DOM.
- `ui/`: Einrichtungs-Screen, Lobby und Spiel als Ansichten. Die Lobby bekommt den QR-Renderer als Funktion übergeben. Kennt keine WebSocket-Details.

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
- Im lokalen Container ist die Einrichtung unter `http://localhost:8080/` erreichbar. Ist das Backend erreichbar, zeigt sie die Level ohne Fehlermeldung (Story 05, AK6).

### Verhalten der Lobby (für Nutzer, Story 02)

- Nach „Weiter“ erscheint die Lobby mit einem großen QR-Code und dem vierstelligen Raumcode.
- Der QR-Code führt auf `<Adresse des Bildschirms>/controller/#<Raumcode>`. Die Adresse ist die, unter der der Bildschirm geöffnet wurde.
- Die Lobby zeigt die Einstellungen aus der Einrichtung (Level-Name, Anzahl, Namen der Item-Arten). Sie ändern sich in der Lobby nicht.
- Jeder beigetretene Spieler steht mit Name und zugewiesener Farbe in der Liste, in Slot-Reihenfolge.
- Beitritt und Verbindungsverlust eines Spielers aktualisieren die Liste sofort. Ein getrennter Spieler bleibt in der Liste und wird mit „getrennt“ markiert.
- Der Bildschirm stellt keine Spielerprüfung an. Maximal 4 Spieler, die Meldung für das fünfte Handy kommt vom Controller.
- Die Lobby hat in dieser Story keinen Start-Button (Story 03).

Details der Schnittstelle stehen in `packages/backend/ARCHITECTURE.md`, `docs/specs/01-spiel-einrichten.md` und `docs/specs/02-lobby-qr-code.md`.

## Offene Punkte

- Level-Vorschau: offen (Story 01).
- Items in Schritt 1 und Grenzen der Itemanzahl: offen (Story 01, Produktwerte).
- Leere Item-Auswahl: als erlaubt angenommen, Entscheidung offen.
- Verhalten, wenn die Verbindung während der Einrichtung abbricht: offen. Der Entwurf liegt nur im Speicher.
- Lobby: Verhalten bei Verbindungsabbruch des Displays in der Lobby: offen (Timeout, Root-Dokument).
- QR-Code bei Aufruf über `localhost`: zeigt auf eine vom Handy nicht erreichbare Adresse. Eine konfigurierbare öffentliche Adresse ist offen.
- Startbutton und Mindestzahl 2: Story 03.
