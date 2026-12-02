# Bomberman mit Handy-Controllern

Ein Bomberman-artiges Multiplayer-Spiel für 2–4 Spieler. Das Spiel läuft auf einem gemeinsamen Bildschirm (Display), gesteuert wird per Handy-Browser. Es gibt keine App-Installation und keinen Account: Das Handy scannt einen QR-Code und öffnet die Controller-Seite.

Die fachliche und technische Architektur steht in [`ARCHITECTURE.md`](ARCHITECTURE.md). Diese README beschreibt, wie das Projekt aufgebaut ist, wie es lokal startet und wie das Docker-Image entsteht.

## Inhalt

- [Projektaufbau](#projektaufbau)
- [Die Grundpakete](#die-grundpakete)
- [Lokaler Start im Container](#lokaler-start-im-container)
- [Lokaler Start ohne Container (Entwicklung)](#lokaler-start-ohne-container-entwicklung)
- [Build für Docker](#build-für-docker)
- [Tests und Typprüfung](#tests-und-typprüfung)

## Projektaufbau

Das Repository ist ein npm-Workspaces-Monorepo. Alle Pakete liegen unter `packages/`, der Container-Build unter `container/`.

```
bomberman/
├── packages/
│   ├── backend/      Produkt: Server (Node, ws), API, Räume, Spielregeln, Game Loop
│   ├── game/         Produkt: Display-Oberfläche (Vite, Lobby, Canvas, QR-Code)
│   ├── controller/   Produkt: Handy-Oberfläche (Vite, Touch-UI), noch ohne Quellcode
│   └── workflow/     Entwicklungswerkzeug (wird in dieser README nicht beschrieben)
├── container/        Dockerfile sowie Skripte für Build, Start und Stop des Containers
├── docs/             Stories und Specs
├── ARCHITECTURE.md   Architektur des Gesamtprojekts
└── package.json      Workspace-Wurzel mit Skripten für alle Pakete
```

## Die Grundpakete

Die drei Produktpakete haben eine klare Aufgabenteilung. Sie sprechen nur über die API des Backends miteinander und importieren keinen Code voneinander.

### `packages/backend` – Server

- Node.js mit dem WebSocket-Paket `ws`. Die einzige Abhängigkeit zur Laufzeit ist `ws`.
- Hält den gesamten Spielzustand im Speicher, pro Raum. Es gibt keine Datenbank.
- Verwaltet Räume, Spieler-Slots, Farben und Session-Tokens (für Wiederbeitritt).
- Führt die autoritative Simulation mit festem Tick (20 Hz) aus. Spielregeln liegen ausschließlich hier.
- Liefert die gebaute Display-Oberfläche unter `/` aus, beantwortet `/health` und stellt den WebSocket unter `/ws` bereit.
- Konfiguration nur über Umgebungsvariablen:

| Variable | Standard | Bedeutung |
|---|---|---|
| `PORT` | `8080` | Port des HTTP- und WebSocket-Servers |
| `HOST` | `0.0.0.0` | Adresse, an die der Server bindet |
| `GAME_DIST_DIR` | leer | Verzeichnis mit der gebauten Display-Oberfläche. Ohne Angabe werden nur `/health` und `/ws` beantwortet. Das Verzeichnis muss eine `index.html` enthalten. |

Weitere Details: [`packages/backend/ARCHITECTURE.md`](packages/backend/ARCHITECTURE.md)

### `packages/game` – Display

- Die Ansicht am gemeinsamen Bildschirm (Browser am TV oder Monitor). Ein reiner Renderer ohne Spiellogik.
- Ablauf: Einrichtung (Level, Items) → Lobby mit QR-Code und Raumcode → Spiel.
- Baut mit Vite nach `packages/game/dist`. Das Backend liefert diesen Build aus.
- Verbindet sich über `/ws` auf derselben Adresse wie die Seite. Die Protokollwahl (`ws:` oder `wss:`) folgt der Seite.
- Im Entwicklungsmodus leitet der Vite-Dev-Server `/ws` an das Backend weiter (Standard `ws://localhost:8080`, änderbar über `BACKEND_URL`).

Weitere Details: [`packages/game/ARCHITECTURE.md`](packages/game/ARCHITECTURE.md)

### `packages/controller` – Handy-Oberfläche

- Die Webseite, mit der Spieler ihre Figur steuern (D-Pad oder Joystick, Bombenknopf). Mobile-first.
- Eine statische Single Page Application. Der Raumcode steckt im URL-Hash, z. B. `/controller/#ABCD`. Der Server braucht dafür keine Sonderregeln.
- Sendet nur Eingaben und Verwaltungsnachrichten und empfängt keinen Spielzustand.
- **Stand:** Das Paket enthält bisher `package.json` und die Architekturregeln. Der Quellcode fehlt noch. Das Backend liefert den Controller deshalb im Container noch nicht aus. Die Adresse `/controller/` ist in dieser Version nicht erreichbar.

Weitere Details: [`packages/controller/ARCHITECTURE.md`](packages/controller/ARCHITECTURE.md)

### Abhängigkeitsregeln

- `backend` hängt von keinem anderen Paket ab.
- `game` und `controller` sprechen nur die API des Backends und importieren nichts aus `backend` oder untereinander.
- Clients bilden die API in eigenen Typen ab. Ein Backend-Wechsel betrifft dann nur diese Schicht.

## Lokaler Start im Container

Das ist der vorgesehene Weg, das Spiel lokal zu starten. Der Rechner braucht nur **Docker** oder **Podman**. Node und npm sind dafür nicht nötig.

**Voraussetzungen**
- Docker Engine ab 24.0 (auch über Docker Desktop) oder Podman ab 5.0.
- Auf macOS mit Podman: `podman machine start`.
- Bash.
- Freier Port 8080.

**Befehle** (aus dem Repository-Wurzelverzeichnis; die Skripte funktionieren auch von überall aufgerufen):

| Zweck | Befehl | Ergebnis |
|---|---|---|
| Image bauen | `./container/build.sh` | Image `bomberman:local` ist vorhanden. |
| Starten | `./container/start.sh` | Baut das Image (der Cache nutzt unveränderte Schichten), startet den Container und wartet, bis `/health` antwortet. |
| Stoppen | `./container/stop.sh` | Stoppt und entfernt den Container. |

**Adressen** (fest, Port 8080)

| Was | Adresse |
|---|---|
| Display (Spieloberfläche) | `http://localhost:8080/` |
| Backend-Status | `http://localhost:8080/health` |
| WebSocket | `ws://localhost:8080/ws` (technisch, kein Browser-Ziel) |

**Hinweise**
- Der Spielzustand liegt nur im Speicher des Containers. Stoppen und Starten verwerfen ihn.
- Die Engine wählt das Skript automatisch: Docker, wenn es läuft, sonst Podman. Mit `BOMBERMAN_ENGINE=docker` oder `BOMBERMAN_ENGINE=podman` lässt sich die Wahl festlegen.
- `BOMBERMAN_START_TIMEOUT` (Standard 60 Sekunden) legt fest, wie lange `start.sh` auf die Bereitschaft wartet.
- `BOMBERMAN_DEBUG=1` zeigt bei fehlgeschlagenen Engine-Abfragen zusätzliche Ausgaben.
- Schlägt ein Schritt fehl, nennt die Ausgabe den Schritt und beendet das Skript mit Exit-Code 1. Die Container-Logs zeigt `docker logs bomberman` bzw. `podman logs bomberman`.
- Der QR-Code des Displays zeigt auf `localhost`. Ein Handy im selben Netz kann diese Adresse nicht erreichen. Das ist ein offener Punkt (siehe `ARCHITECTURE.md`, Abschnitt „Offene Punkte“ und „Lokaler Betrieb im Container“).

## Lokaler Start ohne Container (Entwicklung)

Für die Arbeit am Code ohne Container. Node 24 entspricht der Version im Image.

```bash
# Einmalig: Abhängigkeiten aller Workspaces installieren
npm ci
```

**Variante A: Backend mit fertig gebauter Display-Oberfläche**

```bash
npm run build -w @bomberman/game
npm run build -w @bomberman/backend
GAME_DIST_DIR="$PWD/packages/game/dist" node packages/backend/dist/main.js
```

Danach ist die Oberfläche unter `http://localhost:8080/` erreichbar.

**Variante B: Display mit Hot Reload (Vite)**

Das Backend läuft separat auf Port 8080, der Vite-Dev-Server auf Port 5173:

```bash
# Terminal 1: Backend
npm run build -w @bomberman/backend
node packages/backend/dist/main.js

# Terminal 2: Display mit Vite
npm run dev -w @bomberman/game
```

Danach ist das Display unter `http://localhost:5173/` erreichbar. Läuft das Backend auf einem anderen Host oder Port, setzt man `BACKEND_URL`, z. B. `BACKEND_URL=ws://localhost:9000 npm run dev -w @bomberman/game`.

Ohne `GAME_DIST_DIR` beantwortet das Backend nur `/health` und `/ws`. Der Start scheitert, wenn `GAME_DIST_DIR` auf ein Verzeichnis ohne `index.html` zeigt.

## Build für Docker

Zielplattform ist ein Container-Image, gebaut mit Docker oder Podman. Die Definition liegt in `container/Dockerfile`.

### Aufbau des Dockerfiles

Das Dockerfile ist ein Multi-Stage-Build mit dem Basis-Image `node:24-bookworm-slim`:

1. **Build-Stufe (`build`):** Installiert die Entwicklungsabhängigkeiten von `backend` und `game` (`npm ci`) und baut beide Pakete.
2. **Laufzeit-Stufe (`runtime`):** Enthält nur das Backend-Build-Ergebnis (`dist`), den Build der Display-Oberfläche, die produktiven Abhängigkeiten (nur `ws`) und das Healthcheck-Skript. Quellcode, Tests und Entwicklungswerkzeuge fehlen im Image.

Das Image läuft als Benutzer `node`, nicht als root. Es exponiert Port 8080 und startet mit `node /app/backend/dist/main.js`. Die Umgebungsvariablen `PORT=8080`, `HOST=0.0.0.0` und `GAME_DIST_DIR=/app/game` sind im Image gesetzt.

Der Healthcheck `/app/healthcheck.mjs` fragt `/health` ab. Die Startskripte nutzen ihn, um auf die Bereitschaft zu warten.

Die Datei `.dockerignore` schließt Git, `node_modules`, `dist`-Verzeichnisse, Dokumentation, Entwicklungswerkzeuge sowie die Pakete `workflow` und `controller` vom Build-Kontext aus.

### Image bauen

Der Build-Kontext ist das Repository-Wurzelverzeichnis. Das Dockerfile muss daher mit `-f` angegeben werden.

```bash
# Mit dem Skript (wählt Docker oder Podman automatisch)
./container/build.sh

# Manuell mit Docker
docker build -t bomberman:local -f container/Dockerfile .

# Manuell mit Podman
podman build -t bomberman:local -f container/Dockerfile .
```

Der erste Build dauert einige Minuten, weil `npm ci` Abhängigkeiten lädt. Danach nutzt Docker bzw. Podman den Cache für unveränderte Schichten.

### Image starten

```bash
./container/start.sh
# oder manuell
docker run --rm -p 8080:8080 bomberman:local
```

Für ein Deployment außerhalb des lokalen Rechners ist HTTPS nötig, weil Wake Lock und Vibration auf dem Handy eine sichere Verbindung voraussetzen (siehe `ARCHITECTURE.md`). Das Deployment selbst ist noch nicht festgelegt.

## Tests und Typprüfung

Alle Befehle aus dem Wurzelverzeichnis:

| Zweck | Befehl |
|---|---|
| Alle Tests der Workspaces | `npm test` |
| Typprüfung aller Workspaces | `npm run typecheck` |
| Tests der Container-Skripte | `npm run test:container` |
