# Architektur: Bomberman mit Handy-Controllern

Ein Bomberman-artiges Multiplayer-Spiel für 2–4 Spieler. Das Spiel läuft auf einem gemeinsamen Bildschirm, gesteuert wird per Handy-Browser. Es gibt keine App-Installation und keinen Account: Das Handy scannt einen QR-Code und öffnet die Controller-Seite.

## Ziele und Rahmenbedingungen

- Möglichst niedrige Einstiegshürde: ausschließlich Browser, kein Install, kein Login.
- 2–4 Spieler, Echtzeit-Gameplay auf einem Bildschirm.
- Gitterbasiertes Spielfeld (Bomben, zerstörbare Blöcke).

## Getroffene Entscheidungen

| Bereich | Entscheidung | Begründung |
|---|---|---|
| Transport | WebSocket-Server als Relay und Spiel-Autorität | Robust, einfach zu debuggen, funktioniert in jedem WLAN und Mobilfunknetz |
| Sprache | TypeScript überall | Typsicherheit, die API ist im Backend definiert |
| Server | Node.js mit `ws` | Schlank, wenig Abhängigkeiten |
| Frontends | Vite | Schneller Dev-Server, einfacher Build |
| Rendering | Canvas 2D | Reicht für ein Gitter-Spiel, keine Engine nötig |
| Betrieb lokal | Ein Container-Image mit Backend und Spieloberfläche, Start und Stop über Skripte mit Docker oder Podman | Keine Installation außer Docker oder Podman, ein Port, gleiche Pfade wie im Deployment (Story 05, `docs/specs/05-spiel-im-container-starten.md`) |

## Komponenten

```
 Handy 1..4 (Controller)  --WS-->  Server (Node)  <--WS--  Bildschirm (Display)
   Touch-Eingabe                   Räume + Game Loop        Rendering, Lobby, QR
```

1. **Game-Paket** (Browser am Bildschirm/TV, siehe `packages/game/ARCHITECTURE.md`)
   - Einrichtung (Level, Anzahl und Arten der Items), Lobby (zeigt QR-Code und Raumcode) und eigentliches Spiel.
   - Die Einrichtung ist die erste Ansicht. „Weiter“ legt den Raum mit den gewählten Einstellungen an.
   - Reiner Renderer, enthält keine Spiellogik.
   - Spricht ausschließlich die API des Backends.

2. **Controller-Paket** (Handy-Webseite, mobile-first)
   - Beitritt über QR-URL `/controller/#<ROOMCODE>` (vier Ziffern), eine statische SPA (siehe `packages/controller/ARCHITECTURE.md`).
   - Name eingeben. Die Farbe vergibt das Backend beim Beitritt (Story 02). D-Pad (oder Joystick) und Bombenknopf (Story 04).
   - Verbindet sich nach Sperren oder App-Wechsel automatisch mit dem gespeicherten Token wieder mit seinem Slot.
   - Wake Lock gegen Display-Abschaltung.
   - Sendet Eingaben (Intents) und Verwaltungsnachrichten (Join, Session-Token), empfängt nur Verwaltungsnachrichten.
   - Erhält keinen Spielzustand und keine Spielevents. Vibration ist daher in Schritt 1 nicht vorgesehen.

3. **Backend-Paket** (Node + `ws`, siehe `packages/backend/ARCHITECTURE.md`)
   - Definiert die API, an die sich Controller und Game-Paket halten.
   - Hält den gesamten Spielzustand im Speicher, pro Raum in einer `Map<roomCode, Room>`. Keine Datenbank nötig.
   - Verwaltet Räume, Raum-Einstellungen, Spieler-Slots und Session-Tokens.
   - Hält den Katalog der wählbaren Level und Item-Arten und validiert die Einstellungen.
   - Führt die **autoritative Simulation** mit festem Tick (20 Hz) aus. Der Tick verarbeitet alle Zustandsänderungen, auch die ohne Eingabe (Bomben-Timer, Explosionen, Rundenzeit).
   - Eingaben werden zwischen den Ticks gesammelt. Pro Spieler gilt die letzte Richtung, Bomben werden in einer Warteschlange gehalten.
   - Nach jedem Tick wird an den Display gesendet, sofern sich etwas geändert hat (Dirty-Flag).
   - Einmalige Ereignisse (Explosion, Spieler getroffen) gehen als separate Events nur an den Display.
   - Liefert im Container die Spieloberfläche unter `/` aus und beantwortet `/health` (Story 05, siehe `packages/backend/ARCHITECTURE.md`).


## Designentscheidungen

- **Server-autoritativ.** Handys senden Intents (`{dir}`, `{bomb}`), keine Positionen. Der Server simuliert das Spiel und verhindert Cheating und Desync. Da das Spiel gitterbasiert ist, ist keine Client-Side-Prediction nötig. Der Display interpoliert zwischen Snapshots.
- **Kein Push nur auf Eingabe.** Der Zustand ändert sich auch ohne Eingabe, daher läuft der Tick immer. Die Latenz durch das Warten auf den Tick liegt bei maximal 50 ms.
- **Räume.** Vierstelliger Raumcode plus QR-Code. Der Display ist der Host.
- **Slots und Farben.** Das Backend vergibt beim Beitritt den Slot (0–3) und die Farbe. Der Spieler wählt nur den Namen. Die Lobby erhält nach jeder Änderung die vollständige Spielerliste (Story 02). Ein getrennter Spieler behält seinen Slot.
- **Einstellungen im Backend.** Level, Anzahl und Arten der Items kommen aus dem Katalog des Backends. Der Display zeigt sie an und schickt sie beim Anlegen des Raums zurück. Validiert wird im Backend (Story 01, siehe `docs/specs/01-spiel-einrichten.md`).
- **Reconnect.** Der Server vergibt beim Join ein Session-Token, der Controller speichert es in `localStorage`. Handy-Browser werden oft gewechselt oder gesperrt, daher muss ein Wiederbeitritt möglich sein. Der Wiederbeitritt ist ein `room.join` mit Token. Ein getrennter Slot bleibt reserviert, solange der Raum existiert (Annahme, Story 04). Eine zweite Verbindung mit demselben Token ersetzt die erste. Ein ungültiges Token führt nie zu einem neuen Slot. Siehe `docs/specs/04-controller-beitritt.md`.
- **Verwaltungsnachrichten in beide Richtungen.** Join-Bestätigung, Slot-Zuweisung, Session-Token, Fehler (falscher Raumcode, voller Raum). Spielzustand und Spielevents gehen nie an Controller. Diese Trennung wird im Shared-Paket typisiert.
- **Latenz.** Eingaben als kompakte Nachrichten, nur bei Änderung senden. Ziel: unter 100 ms.
- **Disconnects.** Rejoin über Token. Bricht der Display ab, wird der Raum nach einem Timeout beendet.
- **HTTPS ist Pflicht.** Wake Lock, Vibration und Sicherheit erfordern TLS. Hosting z. B. auf Fly.io oder Render. Zum lokalen Testen am Handy: Vite plus Tunnel (z. B. cloudflared).
- **Ein Deployment.** Der Backend-Server liefert die gebauten Frontends statisch aus (`/` für das Game-Paket, `/controller/` für den Controller) und stellt den WebSocket-Endpunkt bereit. Im lokalen Container laufen beide auf Port 8080. Der Controller ist im Backend ausgelieferbar (`CONTROLLER_DIST_DIR`), im Container-Image aber erst, wenn `container/` angepasst ist (Story 04, Konflikt 1).

## Geplante Projektstruktur

npm-Workspaces-Monorepo mit drei Produktpaketen und einem Entwicklungswerkzeug:

```
packages/backend      Produkt: Node, ws, API, Räume, Spielregeln, Game Loop
packages/game         Produkt: Vite, Lobby, Canvas-Renderer, QR (Display)
packages/controller   Produkt: Vite, Touch-UI
packages/workflow     Entwicklungswerkzeug: Vorgehensmodell und Workflow-Engine
```

Außerdem liegt `container/` im Repo: Dockerfile und Skripte für Build, Start und Stop des lokalen Containers (Story 05). Es ist kein Workspace-Paket und kein Produktpaket.

Abhängigkeitsregeln für die Produktpakete:
- `backend` hängt von keinem anderen Paket ab.
- `game` und `controller` sprechen nur die API des Backends. Sie importieren keinen Code voneinander und nichts aus dem Backend.
- Spielregeln leben ausschließlich im Backend. Der Game-Client rendert nur, was er vom Backend bekommt.

Abhängigkeitsregeln für das Workflow-Paket:
- `workflow` hat mit dem Produkt nichts zu tun und hängt von keinem Produktpaket ab.
- Kein Produktpaket importiert `workflow`.

## Lokaler Betrieb im Container (Story 05)

Das Spiel läuft lokal in einem Container. Der Rechner braucht Docker oder Podman, sonst nichts. Node und npm sind nicht nötig.

**Voraussetzungen** (Annahme, im Abnahmelauf zu bestätigen, siehe `docs/specs/05-spiel-im-container-starten.md`, Abschnitt 7):
- Docker Engine ab 24.0 (auch über Docker Desktop) oder Podman ab 5.0. Auf macOS muss die Podman-Maschine laufen (`podman machine start`).
- Bash.
- Freier Port 8080.

**Befehle** (aus dem Repo-Wurzelverzeichnis):

| Zweck | Befehl | Ergebnis |
|---|---|---|
| Image bauen | `./container/build.sh` | Image `bomberman:local` ist vorhanden. |
| Starten | `./container/start.sh` | Baut das Image neu (Cache nutzt unveränderte Schichten) und startet den Container. Gibt die Adressen aus, Exit 0. |
| Stoppen | `./container/stop.sh` | Stoppt und entfernt den Container. |

**Adressen** (fest, Port 8080):

| Was | Adresse |
|---|---|
| Spieloberfläche | `http://localhost:8080/` |
| Backend-Status | `http://localhost:8080/health` |
| WebSocket des Backends | `ws://localhost:8080/ws` (technisch, nicht als Browser-Ziel gedacht) |
| Controller | `http://localhost:8080/controller/`. Im Image erst nach Anpassung von `container/` enthalten (Story 04). |

**Verhalten für Nutzer**
- Der Spielzustand liegt nur im Speicher des Containers. Stopp und Start verwerfen ihn. Es müssen keine Dateien und Container von Hand gelöscht werden.
- Die Engine wird automatisch gewählt: Docker, wenn es läuft, sonst Podman. Mit `BOMBERMAN_ENGINE=docker` oder `BOMBERMAN_ENGINE=podman` ist die Wahl festlegbar.
- Bei Fehlern nennt die Ausgabe den Schritt. Der Exit-Code ist 1. Ist keine Engine gestartet, nennt die Meldung die Engine, die zu starten ist.
- Der QR-Code der Lobby zeigt auf `localhost`. Ein Handy kann diese Adresse nicht erreichen (siehe `packages/game/ARCHITECTURE.md`, offene Punkte).

## Meilensteine

1. **Skelett.** Monorepo, Server mit Räumen, Display zeigt QR-Code, Handy tritt bei, Eingaben erscheinen am Display. Transportweg und Latenz werden gemessen.
2. **Spielkern.** Karte, Bewegung, Bomben, Explosionen, zerstörbare Blöcke in `shared`, Server-Tick.
3. **Spielablauf.** Lobby, Runden, Tod und Sieg, Punktestand, Reconnect.
4. **Polish.** Grafik, Sound, Power-ups, Controller-UX, Deployment.

## Offene Punkte

- Joystick oder D-Pad: Entscheidung am echten Gerät testen.
- Sound nur am Display. Browser verlangen einen Klick vor dem Abspielen (Autoplay-Policy).
- Skalierung ist kein Thema (wenige Räume), ein Server-Prozess genügt.

## Verifikation (Meilenstein 1)

- `npm run dev` starten, Display öffnen, QR-Code mit einem echten Handy scannen (über Tunnel oder LAN-IP).
- Eingaben erscheinen am Display, auch mit 4 Handys parallel.
- Handy sperren und wieder entsperren: Reconnect funktioniert.
- Simulation in `shared` mit Vitest testen.
