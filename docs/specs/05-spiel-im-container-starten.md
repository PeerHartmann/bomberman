# Spezifikation 05: Spiel im Container starten

- Story: `docs/stories/05-spiel-im-container-starten.md` (Kopf: Pakete `backend`, `game`)
- Phase: Spezifikation (Architekt)
- Betroffene Dokumentation: `ARCHITECTURE.md`, `packages/backend/ARCHITECTURE.md`, `packages/game/ARCHITECTURE.md`

## 1. Ziel und Abgrenzung

Ein einziges Container-Image enthält Backend, Spieloberfläche und Controller. Drei Befehle bauen das Image, starten das Spiel und stoppen es. Ein Rechner braucht dafür nur Docker oder Podman. Node, npm und Projektabhängigkeiten werden im Image gebaut, nicht auf dem Host.

Nach dem Start laufen Backend, Spieloberfläche und Controller auf Port 8080 desselben Containers. Der Controller ist unter `/controller/` erreichbar; der QR-Code der Lobby verweist darauf. Die Spieloberfläche und der Controller erreichen das Backend über die Adresse, unter der sie geladen wurden. Ein Stopp verwirft den Spielzustand.

Nicht Teil dieser Spezifikation:
- Veröffentlichung des Images in einer Registry (Story, „Nicht im Umfang“).
- Persistenz des Spielzustands. Der Zustand bleibt im Speicher des Prozesses.
- Erreichbarkeit vom Handy aus. Der QR-Code zeigt auf die Adresse, unter der der Bildschirm geöffnet ist. Das bleibt offen (Spec 02, Abschnitt 7, offene Frage 5).
- Windows ohne WSL. Die Skripte sind Bash-Skripte für macOS und Linux.

## 2. Entscheidungen dieser Spezifikation

| Thema | Entscheidung | Begründung |
|---|---|---|
| Image | Ein Image `bomberman:local` mit Backend, Spieloberfläche und Controller. | Die Root-Doku verlangt „Ein Deployment“: das Backend liefert die Spieloberfläche aus. Ein Port genügt, es gibt keine Abstimmung zwischen Containern. |
| Adressen | Port 8080 auf dem Host und im Container. Spieloberfläche unter `/`, Controller unter `/controller/`, Backend-Status unter `/health`, WebSocket unter `/ws`. | Die Story verlangt feste Adressen. Der Vite-Proxy im Game-Paket nutzt bereits `ws://localhost:8080` als Standard. Die Story spricht von „Adressen“ im Plural. Gemeint sind hier Pfade auf einem Port (Abschnitt 7, offene Frage 2). |
| Befehle | Bash-Skripte im Verzeichnis `container/`: `build.sh`, `start.sh`, `stop.sh`. Keine npm-Skripte für Start und Stop. | Ein npm-Skript setzt Node auf dem Host voraus und verletzt AK3. |
| Engine | Docker und Podman werden über dieselben Befehle angesprochen (`build`, `run`, `ps`, `rm`, `inspect`, `info`). Auswahl: Docker, wenn es läuft, sonst Podman. Überschreibbar mit `BOMBERMAN_ENGINE`. | Ein Rechner hat oft nur eines der beiden. Mit dem Override lässt sich die Wahl testen. |
| Build im Start | `start.sh` führt den Build immer aus. Der Docker-Layer-Cache macht unveränderte Läufe schnell. | Registry ist ausgeklammert, also muss der Start selbst bauen (AK3). Ein Image aus einem älteren Quellstand wird so nicht gestartet. |
| Exit-Codes | `0` bei Erfolg, `1` bei jedem Fehler. Die Fehlermeldung nennt den Schritt. | Die Story verlangt nur „ungleich 0“. Weniger Codes sind weniger Vertrag. |
| Schritte | Jeder Fehler nennt den Schritt im Wortlaut der Tabelle in Abschnitt 4.2. | AK2 verlangt die Nennung des Schritts. |
| Bereitschaft | Der Start meldet Erfolg erst, wenn der Container-Healthcheck `healthy` meldet. Der Healthcheck läuft im Container und fragt `/health` ab. | Der Host braucht dafür kein Werkzeug außer der Engine (AK3). Die Adresse wird nur ausgegeben, wenn das Backend antwortet. |
| Health-Antwort | `/health` antwortet mit `{"service":"bomberman","status":"ok"}`. | Das Feld `service` unterscheidet das Spiel von einem anderen Dienst auf Port 8080. |
| Container-Name | Fester Name `bomberman`, Label `bomberman.stack=local`. Ein Spiel pro Rechner. | Stop findet den Container eindeutig. Ein zweiter Start meldet „läuft bereits“. |
| Stop | Idempotent: ohne laufenden Container Exit 0 mit „Das Spiel läuft nicht.“. Stop prüft alle verfügbaren Engines. | Startete man mit Podman und Docker läuft nun auch, muss Stop trotzdem den richtigen Container finden. |
| Statische Auslieferung | Nur aktiv, wenn die Umgebungsvariable `GAME_DIST_DIR` gesetzt ist. Ohne Variable bleibt das Verhalten wie bisher (Entwicklung über Vite). |
| Controller-Auslieferung | Nur aktiv, wenn `CONTROLLER_DIST_DIR` gesetzt ist. Im Image ist es `/app/controller`. Der Controller wird im Image mit `npm run build` gebaut, die Laufzeitstufe enthält nur seine Ausgabe. Ein fehlender Controller im Image wird per Test (E1.5) abgesichert, nicht per Start-Abbruch. | Der QR-Code der Lobby zeigt auf `/controller/`. Ohne Controller im Image wäre dieser Link tot (Abschnitt 7, Konflikt 1). | Der Entwicklungsbetrieb ändert sich nicht. |
| Lebenszyklus | Das Backend beendet sich bei `SIGTERM` und `SIGINT` geordnet mit Exit 0. | Ohne Signal-Handler ignoriert Node das `SIGTERM` von `docker stop` als PID 1 und wird nach 10 s hart beendet. |
| Keine Volumes | Kein Volume, kein Bind-Mount. | Story AK8: Der Zustand wird verworfen, ohne dass Dateien von Hand gelöscht werden. |
| Runtime-Basis | Node 24 LTS (Annahme, siehe Abschnitt 7). Der Container läuft als Nicht-Root-Benutzer. | Aktuelle LTS-Linie. Kein Root-Prozess im Container. |

## 3. Betroffene Bereiche

**backend**
- Neuer Einstieg `main.ts`: liest die Konfiguration, startet den Server mit dem Produktkatalog, beendet sich geordnet bei Signalen.
- `server.ts` (HTTP-Ebene): Endpunkt `/health`, statische Auslieferung der Spieloberfläche aus `GAME_DIST_DIR` und des Controllers aus `CONTROLLER_DIST_DIR` unter `/controller/`, Pfadprüfung. Der WebSocket-Endpunkt bleibt unverändert.
- Konfiguration: `PORT`, `HOST`, `GAME_DIST_DIR`, `CONTROLLER_DIST_DIR`. Ungültige Werte brechen den Start mit Fehlermeldung ab.
- Build: `npm run build` erzeugt lauffähige JavaScript-Dateien. Der Typecheck bleibt ohne Ausgabe (`noEmit`).
- Keine neue Abhängigkeit. Die HTTP-Auslieferung nutzt nur Node-Module.

**game**
- Neues `logic/socket-url.ts`: `buildSocketUrl(location)` leitet die WebSocket-Adresse aus der Herkunft der Seite ab (Pfad `/ws`, `ws:` oder `wss:`). Ohne DOM.
- `main.ts` nutzt `buildSocketUrl` statt der bisherigen Inline-Berechnung. Verhalten gleich.
- `ui/`: keine Änderung. Die Einrichtung zeigt nach Verbindung den Katalog, bei Ladefehler die bestehende Meldung.

**Infrastruktur (kein Produktpaket, kein Workspace)**
- `container/Dockerfile`: mehrstufiger Build. Die Laufzeitstufe enthält nur Backend-Build, Produktions-Abhängigkeiten, die gebaute Spieloberfläche und die gebaute Controller-Ausgabe. Die Build-Stufe baut Backend, Spieloberfläche und Controller.
- `.dockerignore` im Repo-Wurzelverzeichnis: schließt `.git`, `.tmp`, `.workflow`, `.idea`, `docs`, `node_modules` und `packages/workflow` aus. `packages/controller` ist nicht ausgeschlossen, weil der Controller im Image gebaut wird.
- `container/build.sh`, `container/start.sh`, `container/stop.sh`, gemeinsame Engine-Logik in `container/lib/engine.sh`.
- `container/test/`: Tests für die Skripte und die Dokumentation, mit dem eingebauten Test-Runner `node:test`.
- Root-`package.json`: Skript `test:container` (`node --test container/test/`). Die End-to-End-Tests laufen nur mit `BOMBERMAN_E2E=1`.

**controller**: Quellcode unverändert. Der Controller wird im Image gebaut (siehe Infrastruktur).

**workflow**: nicht betroffen.

## 4. Schnittstellen

### 4.1 Befehle

Alle Befehle werden aus dem Repo-Wurzelverzeichnis gestartet. Die Skripte wechseln intern in dieses Verzeichnis.

| Befehl | Zweck | Erfolg | Exit-Codes |
|---|---|---|---|
| `./container/build.sh` | Baut das Image `bomberman:local`. | Letzte Zeile: „Image bomberman:local gebaut.“ | `0` Erfolg, `1` Fehler |
| `./container/start.sh` | Baut das Image (siehe Abschnitt 2), startet den Container und wartet auf Bereitschaft. | Adressen (siehe 4.2), Exit 0. | `0` Erfolg, `1` Fehler |
| `./container/stop.sh` | Stoppt und entfernt den Container `bomberman` in allen verfügbaren Engines. | „Das Spiel ist gestoppt.“ oder „Das Spiel läuft nicht.“ | `0` Erfolg, `1` Fehler beim Entfernen |

Die Skripte sind ausführbar (Mode mit Ausführungsbit). Sie benötigen Bash und die Engine-Befehle, sonst nichts.

### 4.2 Schritte und Meldungen

Jede Fehlermeldung beginnt mit „Fehler im Schritt „<Name>“:“ oder nennt den Grund direkt bei den Voraussetzungen. Die Engine-Ausgabe kommt bei Build- und Startfehlern nach der Meldung.

**Voraussetzungen (build.sh und start.sh).** `stop.sh` meldet bei fehlender Engine „Das Spiel läuft nicht.“ mit Exit 0 (Abschnitt 4.2, Stop).

| Lage | Meldung (Wortlaut) |
|---|---|
| Keine Engine installiert | „Weder Docker noch Podman ist installiert. Bitte eines der beiden installieren.“ |
| Docker installiert, nicht gestartet | „Docker ist nicht gestartet. Bitte Docker starten, zum Beispiel Docker Desktop.“ |
| Podman installiert, nicht gestartet | „Podman ist nicht gestartet. Bitte Podman starten, auf macOS mit „podman machine start“.“ |
| Keine Engine gestartet, mindestens eine installiert | Eine Zeile je nicht gestarteter Engine (Texte oben), danach „Bitte Docker oder Podman starten und den Befehl erneut ausführen.“ |
| `BOMBERMAN_ENGINE` mit unbekanntem Wert | „BOMBERMAN_ENGINE muss docker oder podman sein.“ |
| `BOMBERMAN_ENGINE` nennt eine nicht gestartete Engine | Die Meldung der betroffenen Engine aus der Tabelle oben. Es wird keine andere Engine genommen. |

Die technische Ausgabe der Engine (zum Beispiel „Cannot connect to the Docker daemon“) erscheint bei diesen Fällen nicht. Sie ist nur mit `BOMBERMAN_DEBUG=1` sichtbar.

**Build (build.sh; start.sh ruft denselben Schritt auf)**

| Schritt | Fehlerfall | Meldung |
|---|---|---|
| Image bauen | Engine-Build endet mit Exit ungleich 0 | „Fehler im Schritt „Image bauen“.“ Danach die Engine-Ausgabe. |

**Start (start.sh)**

| Schritt | Fehlerfall | Meldung |
|---|---|---|
| Laufenden Container prüfen | Container `bomberman` läuft bereits | „Das Spiel läuft bereits unter http://localhost:8080/. Zuerst ./container/stop.sh ausführen.“ Kein Build, kein Start. |
| Image bauen | wie Build | wie Build |
| Alten Container entfernen | Gestoppter Container mit Namen `bomberman` existiert | Kein Fehler. Der Container wird still entfernt. Schlägt das Entfernen fehl: „Fehler im Schritt „Alten Container entfernen“.“ |
| Container starten | Engine lehnt `run` ab, zum Beispiel weil Port 8080 belegt ist | „Fehler im Schritt „Container starten“: Port 8080 ist vermutlich belegt.“ Danach die Engine-Ausgabe. |
| Bereitschaft prüfen | Status `unhealthy`, oder Timeout ohne `healthy` | „Fehler im Schritt „Bereitschaft prüfen“: Das Backend ist nicht bereit.“ Danach der Hinweis „Logs: <engine> logs bomberman“. Der Container wird entfernt. |

**Erfolg (start.sh)**

```
Das Spiel läuft.
  Spieloberfläche: http://localhost:8080/
  Backend-Status:  http://localhost:8080/health
  Stoppen:         ./container/stop.sh
```

**Stop (stop.sh)**

| Schritt | Fehlerfall | Meldung |
|---|---|---|
| Container entfernen | `rm` schlägt fehl | „Fehler im Schritt „Container entfernen“.“ Exit 1. |

### 4.3 Adressen und HTTP-Endpunkte

Adressen auf dem Host (Port 8080 fest, nicht konfigurierbar):

| Was | Adresse | Antwort |
|---|---|---|
| Spieloberfläche | `http://localhost:8080/` | `index.html` der Spieloberfläche, Content-Type `text/html` |
| Backend-Status | `http://localhost:8080/health` | `200`, `application/json`, `{"service":"bomberman","status":"ok"}` |
| WebSocket des Backends | `ws://localhost:8080/ws` | WebSocket (technisch, kein Browser-Ziel) |
| Controller | `http://localhost:8080/controller/` | `index.html` des Controllers, Content-Type `text/html` |

HTTP-Verhalten des Backends:

| Methode | Pfad | Antwort |
|---|---|---|
| `GET`, `HEAD` | `/health` | `200` mit JSON wie oben. |
| `GET`, `HEAD` | `/` | `index.html` aus `GAME_DIST_DIR`. Nur wenn `GAME_DIST_DIR` gesetzt ist. |
| `GET`, `HEAD` | `/<datei>` | Datei aus `GAME_DIST_DIR`. Content-Type nach Dateiendung. Unbekannte Endung: `application/octet-stream`. |
| `GET`, `HEAD` | `/controller/`, `/controller/<datei>` | `index.html` bzw. Datei aus `CONTROLLER_DIST_DIR`. Nur wenn die Variable gesetzt ist. Content-Type und Pfadprüfung wie bei `GAME_DIST_DIR`. |
| `GET`, `HEAD` | Pfad außerhalb von `GAME_DIST_DIR` oder `CONTROLLER_DIST_DIR`, auch kodiert (`..`, `%2e%2e`, `%2f`) | `404`. Der Dateiinhalt wird nie geliefert. |
| andere Methoden | statische Pfade und `/health` | `405`. |
| Upgrade | `/ws` | WebSocket wie bisher. |
| alle übrigen | | `404`. |

### 4.4 Umgebungsvariablen

| Variable | Gilt für | Standard | Verhalten bei ungültigem Wert |
|---|---|---|---|
| `PORT` | Backend | `8080` | Ganze Zahl von 1 bis 65535. Sonst bricht der Start mit Fehlermeldung ab, Exit ungleich 0. |
| `HOST` | Backend | `0.0.0.0` | Keine Prüfung über die Syntax hinaus. Der Bind-Fehler wird gemeldet. |
| `GAME_DIST_DIR` | Backend | nicht gesetzt | Gesetzt, aber ohne `index.html`: Start bricht ab. Nicht gesetzt: keine Spieloberfläche, nur `/health` und `/ws`. |
| `CONTROLLER_DIST_DIR` | Backend | nicht gesetzt | Gesetzt, aber ohne `index.html`: Start bricht ab. Nicht gesetzt: kein Controller unter `/controller/`. |
| `BOMBERMAN_ENGINE` | Skripte | automatisch | `docker` oder `podman`. Sonst Fehler (siehe 4.2). |
| `BOMBERMAN_START_TIMEOUT` | `start.sh` | `60` | Sekunden bis „Bereitschaft prüfen“ fehlschlägt. Ganze Zahl größer 0. |
| `BOMBERMAN_DEBUG` | Skripte | nicht gesetzt | `1`: Engine-Ausgabe auch bei Voraussetzungsfehlern. |
| `BOMBERMAN_E2E` | Tests | nicht gesetzt | `1`: End-to-End-Tests laufen. Sie brauchen eine laufende Engine. |

Im Container sind gesetzt: `PORT=8080`, `HOST=0.0.0.0`, `GAME_DIST_DIR=/app/game`, `CONTROLLER_DIST_DIR=/app/controller`.

### 4.5 Ablauf

1. `start.sh` prüft die Engine, prüft auf einen laufenden Container, baut das Image und entfernt einen gestoppten Container gleichen Namens.
2. `start.sh` startet den Container mit Name, Label, Port 8080 und Healthcheck. Der Healthcheck ruft `/health` im Container ab.
3. `start.sh` fragt den Status ab, bis `healthy` oder Timeout. Erst dann erscheinen die Adressen, Exit 0.
4. `stop.sh` entfernt alle Container mit Label `bomberman.stack=local` in den verfügbaren Engines.
5. Ein erneutes `start.sh` nach `stop.sh` startet einen leeren Prozess. Der Raumzustand ist verworfen.

Der Container stoppt bei `SIGTERM` innerhalb von 10 Sekunden. Der Prozess antwortet nicht mehr auf neue Verbindungen. Offene WebSocket-Verbindungen werden geschlossen.

## 5. Datenmodell

**Image `bomberman:local`**
- Inhalt: Backend-Build und Produktions-Abhängigkeiten des Backends, Spieloberfläche (Ausgabe des Game-Builds) unter `/app/game`, Controller (Ausgabe des Controller-Builds) unter `/app/controller`. Keine Quellen von `workflow`, keine `.ts`-Quellen von `controller`, keine Tests, keine Entwicklungswerkzeuge.
- Läuft als Nicht-Root-Benutzer.

**Container `bomberman`**
- Label `bomberman.stack=local`.
- Port 8080 host und container. Kein Volume.
- Healthcheck im Container: Abruf von `/health`.

**Laufzeit (Speicher, unverändert zu Story 01/02)**
- `Map<roomCode, Room>` im Prozess. Ein Neustart leert sie.
- Die Spielerliste und die Einstellungen sind nur im Speicher. Es gibt keine Datei, keine Datenbank.

**Konfiguration**
- Keine Datei. Nur Umgebungsvariablen (Abschnitt 4.4).

## 6. Testplan je Akzeptanzkriterium

**Testebenen**

- **U** Unit, Backend: reine Funktionen (Konfiguration), Vitest.
- **I** Integration, Backend: echter Server auf freiem Port, Vitest. Prozesstests starten das gebaute Backend (`dist/main.js`) als Kindprozess.
- **L** Logik, Game: `buildSocketUrl`, ohne DOM, Vitest.
- **K** Komponente, Game: Einrichtung mit jsdom und gemocktem API-Client, Vitest.
- **S** Skript, Container: `node:test`. Die Skripte laufen gegen eine Stub-Engine. Das ist ein Shell-Skript namens `docker` bzw. `podman` im Testverzeichnis. Es protokolliert seine Aufrufe und liefert Exit-Codes und Ausgaben nach Umgebungsvariablen. Keine echte Engine nötig. Läuft in `npm run test:container`.
- **E** End-to-End, Container: echte Engine, echte Skripte, echter Container. Läuft nur mit `BOMBERMAN_E2E=1`. Nicht im Standard-`npm test`.
- **A** Architektur: statische Prüfung über Tests (Dateiinhalt, Imports, Abhängigkeiten).
- **D** Dokumentation: Textprüfung der Doku.

**Testfixtures**

- Backend: ein Testverzeichnis `game-dist` mit `index.html` und `assets/app.js`, im Test angelegt. Der Controller-Testfall nutzt das bestehende Support-Modul aus Spec 04. Testkatalog aus Spec 01 (`lvl-a`, `lvl-b`, Items `item-x/y/z`). Raumcode über den injizierten Generator. Kein Produktkatalog in I-Tests.
- Game: Fake-API mit Katalog (`lvl-c`, `item-y`), Fake-API mit Ladefehler, Location-Strings wie unten.
- Stub-Engine: je Szenario per Umgebungsvariable steuerbar (`STUB_INFO`, `STUB_IMAGE_EXISTS`, `STUB_BUILD_EXIT`, `STUB_RUN_EXIT`, `STUB_HEALTH`, `STUB_PS_IDS`). Protokolliert jeden Aufruf in eine Datei, damit die Reihenfolge prüfbar ist.
- E-Tests: Image `bomberman:local` wird vor dem Lauf nicht manuell gelöscht. Ein E-Test entfernt es nur in E3.1 selbst.

### AK1: Dokumentierter Build-Befehl, Images im lokalen Container-System

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| S1.1 | S | `build.sh`, Stub-Engine mit Build-Exit 0. | Genau ein `build`-Aufruf mit Tag `bomberman:local`, Dockerfile `container/Dockerfile`, Kontext Repo-Wurzel. Exit 0. |
| E1.1 | E | Nach `build.sh` mit echter Engine: `images`-Auflistung. | Eintrag Repository `bomberman`, Tag `local`. |
| E1.2 | E | `run --rm` auf `bomberman:local`, Dateiprüfung. | Vorhanden: `/app/backend/dist/main.js`, `/app/game/index.html` und `/app/controller/index.html`. Alle drei Teile sind im Image. |
| E1.3 | E | Inhalt des Images (`find /app -path '*controller*' -name '*.ts'` und Entsprechendes für `workflow`). | Keine `.ts`-Quelldateien von `workflow` oder `controller`. Kein `vitest` und kein `typescript` in den Produktions-Abhängigkeiten. |
| E1.5 | E | `run --rm` auf `bomberman:local`, Inhalt von `/app/controller`. | `index.html` vorhanden, mindestens eine JS-Datei unter `assets/`. Die Datei ist nicht leer. |
| E1.4 | E | `id -u` im Container. | Ungleich 0 (Nicht-Root). |

### AK2: Build-Befehl endet mit Exit 0 bei Erfolg, sonst ungleich 0 mit Schrittnennung

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| S2.1 | S | Stub: `build` endet mit Exit 1 und Ausgabe „boom“. | `build.sh` Exit ungleich 0. Ausgabe enthält „Fehler im Schritt „Image bauen““ und „boom“. |
| S2.2 | S | Stub: `build` endet mit Exit 0. | `build.sh` Exit 0. Letzte Zeile enthält „gebaut“. |
| E2.1 | E | Realer Build-Fehler: Umgebungsvariable `BOMBERMAN_DOCKERFILE_OVERRIDE` zeigt auf eine Datei mit ungültiger Anweisung. | Exit ungleich 0, Schrittname in der Ausgabe. |

Hinweis zu E2.1: Diese Variable ist nur für den Testlauf gedacht. Sie wird nicht dokumentiert. Die Umsetzung ist offen (Abschnitt 7, offene Frage 6). Alternativ prüft S2.1 den Fehlerpfad vollständig.

### AK3: Startbefehl startet ohne vorherigen Build und ohne Spiel-Software auf dem Host

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| S3.1 | S | `start.sh`, Stub: Image existiert nicht, `run` und Healthcheck erfolgreich. | `build`-Aufruf liegt im Protokoll vor dem `run`-Aufruf. Exit 0. |
| S3.2 | S | `start.sh`, Stub: Image existiert. | `build` wird trotzdem aufgerufen (Entscheidung Abschnitt 2). Exit 0. |
| A3.1 | A | Textprüfung von `container/*.sh` und `container/lib/`. | Keine Aufrufe von `node`, `npm`, `npx`, `yarn`, `pnpm`. |
| E3.1 | E | Lauf mit `PATH`, das nur das Verzeichnis der Engine und die Systempfade enthält. `node` ist in dieser Umgebung nicht auffindbar (vorher geprüft). Image vorher mit `image rm` entfernt. `start.sh`. | Exit 0, Adressen ausgegeben. `GET http://localhost:8080/health` antwortet mit 200. |

### AK4: Startbefehl endet mit Adresse und Exit 0, sonst Exit ungleich 0 mit Fehlermeldung

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| S4.1 | S | Stub: Build, `run` und Healthcheck (`healthy`) erfolgreich. | Ausgabe enthält „http://localhost:8080/“. Exit 0. |
| S4.2 | S | Stub: `run` endet mit Exit 125. | Exit ungleich 0. Ausgabe enthält „Fehler im Schritt „Container starten““ und den Hinweis „Port 8080“. Keine Erfolgsmeldung. |
| S4.3 | S | Stub: Status bleibt `starting`. `BOMBERMAN_START_TIMEOUT=2`. | Exit ungleich 0. Ausgabe enthält „Fehler im Schritt „Bereitschaft prüfen““. Protokoll zeigt `rm -f` des Containers nach `run`. |
| S4.4 | S | Stub: Status wird `unhealthy`. | Exit ungleich 0 vor Ablauf des Timeouts. Ausgabe enthält „Bereitschaft prüfen“ und den Logs-Hinweis. |
| S4.5 | S | Stub: `build` schlägt fehl. | Exit ungleich 0. Ausgabe nennt „Image bauen“. Kein `run`-Aufruf im Protokoll. |
| E4.1 | E | Echter Start, Erfolgsfall. | Exit 0. Ausgabe enthält „http://localhost:8080/“ und „http://localhost:8080/health“. |

### AK5: Spieloberfläche im Browser unter fester Adresse, Startseite ohne Fehlermeldung

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| I5.1 | I | Backend mit `gameDistDir` = Testverzeichnis. `GET /`. | `200`, `text/html`, Inhalt = `index.html` des Testverzeichnisses. |
| I5.2 | I | `GET /assets/app.js`. | `200`, `application/javascript`, Inhalt stimmt. |
| I5.3 | I | `GET /nicht-da`, `GET /%2e%2e/package.json`, `GET /..%2fpackage.json`, `GET /assets/../../package.json`. | Jeweils `404`. Kein Dateiinhalt außerhalb des Verzeichnisses. |
| I5.4 | I | Backend ohne `gameDistDir`. `GET /`. | `404`. Verhalten wie bisher. |
| I5.5 | I | Backend mit `controllerDistDir`, `GET /controller/` und Datei unter `/controller/assets/`, Pfadausbruch, Backend ohne Variable. | Abgedeckt durch die bestehenden Tests `packages/backend/test/controller-static.test.ts` (I1.1 bis I1.5, Spec 04). Kein neuer Backend-Test nötig. |
| E5.1 | E | Nach `start.sh`: `GET http://localhost:8080/`. | `200`, `text/html`, Body enthält `id="app"`. Kein Status 5xx. |
| E5.2 | E | Nach `start.sh`: `GET http://localhost:8080/controller/`, danach alle im HTML referenzierten Skript- und Stylesheet-Pfade. | `200` für die Seite und alle Assets, `text/html` bzw. JavaScript/CSS. Kein Status 5xx. |

### AK6: Backend und Spieloberfläche laufen gleichzeitig, beide erreichbar, Spieloberfläche zeigt Verbindung ohne Fehler

Definition „zeigt an, dass sie das Backend erreicht“: Die Einrichtung zeigt den vom Backend geladenen Katalog (Level-Liste) und keine Ladefehlermeldung. Der Ladefehler ist in `packages/game/ARCHITECTURE.md`, Abschnitt 4, festgelegt. Diese Spezifikation übernimmt ihn unverändert.

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| U6.1 | U | `parseConfig({})`. | `PORT` 8080, `HOST` `0.0.0.0`, `GAME_DIST_DIR` undefiniert. |
| U6.2 | U | `parseConfig({PORT: "abc"})`, `{PORT: "0"}`, `{PORT: "65536"}`. | Jeweils Fehler mit Hinweis auf `PORT`. |
| I6.1 | I | Backend mit `gameDistDir`. `GET /health`, danach WebSocket `/ws` auf derselben Adresse, `setup.options.get`. | `/health`: `200`, JSON mit `service: "bomberman"`, `status: "ok"`. WebSocket: Antwort `setup.options`. |
| I6.2 | I | Konfiguration mit `GAME_DIST_DIR` ohne `index.html`. Start des Backends. | Start bricht mit Fehlermeldung ab, der Prozess endet mit Exit ungleich 0. |
| L6.1 | L | `buildSocketUrl("http://localhost:8080/")`, `buildSocketUrl("https://spiel.example/")`, `buildSocketUrl("http://192.168.0.20:8080/index.html")`. | `ws://localhost:8080/ws`, `wss://spiel.example/ws`, `ws://192.168.0.20:8080/ws`. |
| K6.1 | K | Einrichtung mit Fake-API, die den Katalog liefert. | Die Level sind sichtbar. Der Fehlerbereich (`role="alert"`) ist leer. Der Ladefehlertext ist nicht vorhanden. |
| K6.2 | K | Fake-API, Laden schlägt fehl. | Der Ladefehlertext „Die Einstellungen konnten nicht geladen werden. Weiter ist gesperrt.“ ist sichtbar. Gegenprobe zu K6.1. |
| E6.1 | E | Nach `start.sh`: `GET http://localhost:8080/health`. | `200`, JSON wie in I6.1. |
| E6.2 | E | Nach `start.sh`: WebSocket `ws://localhost:8080/ws`, Nachricht `setup.options.get`. | Antwort `setup.options` mit mindestens einem Level. |
| E6.3 | E | Nach `start.sh`: Raum über WebSocket anlegen (`room.create`, Katalog-IDs `level-1`, Anzahl 5, `item-1`), dann mit dem Raumcode per `room.join` beitreten, wie ein Controller es tut. Nachrichtenformat wie in Spec 04. | `room.join` antwortet ohne `error`. Der Controller-Pfad `/controller/` liefert dazu 200 (E5.2). |

### AK7: Stopbefehl beendet Backend und Spieloberfläche, Adressen danach nicht erreichbar

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| S7.1 | S | `stop.sh`, Stub: `ps` liefert zwei IDs mit Label. | `rm -f` mit beiden IDs. Exit 0. Ausgabe „Das Spiel ist gestoppt.“ |
| S7.2 | S | `stop.sh`, Stub: `ps` liefert keine ID. | Exit 0. Ausgabe „Das Spiel läuft nicht.“ Kein `rm`-Aufruf. |
| S7.3 | S | `stop.sh`, keine Engine gestartet. | Exit 0. Ausgabe „Das Spiel läuft nicht.“ Keine Fehlermeldung zur Engine. |
| S7.4 | S | `stop.sh`, Stub: `rm -f` endet mit Exit 1. | Exit ungleich 0. Ausgabe enthält „Fehler im Schritt „Container entfernen““. |
| I7.1 | I | Gebautes Backend (`dist/main.js`) mit Port 0 und Testkatalog, `SIGTERM` senden. | Prozess endet innerhalb von 2 Sekunden mit Exit 0. Der Port ist danach frei. |
| E7.1 | E | Nach `stop.sh`: `GET /`, `GET /health`, WebSocket `/ws`. | Alle drei schlagen mit Verbindungsfehler fehl (keine Antwort). |
| E7.2 | E | Während das Spiel läuft: `docker stop` bzw. `podman stop` auf `bomberman` direkt. Dauer messen, danach ExitCode über `inspect` lesen. | Dauer unter 10 Sekunden. ExitCode 0. |

### AK8: Neustart nach Stopp, Zustand verworfen, ohne manuelles Aufräumen

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| S8.1 | S | `start.sh`, Stub: gestoppter Container `bomberman` existiert. | `rm -f` des alten Containers liegt vor dem `run`. Exit 0. |
| S8.2 | S | `start.sh`, Stub: laufender Container `bomberman`. | Exit ungleich 0. Ausgabe „Das Spiel läuft bereits“. Kein `build`-, kein `run`-Aufruf. |
| I8.1 | I | Server A: Raum anlegen (`room.create`), Server A schließen. Server B mit neuem Prozess starten. `room.join` mit dem Code aus A. | `error room.unknown`. Der Raum ist nicht mehr vorhanden. |
| E8.1 | E | `start.sh`. Über WebSocket `room.create` (Katalog-IDs `level-1`, Anzahl 5, `item-1`) und Code merken. `stop.sh`. `start.sh`. `room.join` mit dem gemerkten Code. | Exit 0 bei beiden Starts. `room.join` antwortet mit `error room.unknown`. Danach liefert `setup.options.get` wieder den Katalog (Zustand aus AK6 erreicht). |

### AK9: Dokumentation nennt Befehle, Adressen und Voraussetzungen einschließlich Versionen

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| D9.1 | D | Textprüfung von `ARCHITECTURE.md` (Root). | Enthält die Befehle `./container/build.sh`, `./container/start.sh`, `./container/stop.sh`, die Adressen `http://localhost:8080/`, `http://localhost:8080/health`, `ws://localhost:8080/ws`, und die Versionsangaben zu Docker und Podman. |
| S9.2 | S | Textprüfung: die drei Befehls-Dateien existieren und sind ausführbar. | Alle drei vorhanden, Ausführungsbit gesetzt. |

### AK10: Keine laufende Engine, verständliche Meldung statt technischer Fehlerkette

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| S10.1 | S | Docker installiert, `info` schlägt fehl, Podman nicht installiert. `build.sh` und `start.sh`. | Exit ungleich 0. Ausgabe enthält „Docker ist nicht gestartet“. Die Stub-Ausgabe „Cannot connect“ fehlt. |
| S10.2 | S | Keine Engine installiert. | Exit ungleich 0. Ausgabe enthält „Weder Docker noch Podman ist installiert“. |
| S10.3 | S | Nur Podman installiert, `info` schlägt fehl. | Exit ungleich 0. Ausgabe enthält „Podman ist nicht gestartet“. |
| S10.4 | S | Docker und Podman laufen. Ohne Override. | Die Aufrufe gehen an Docker. Keine `run`-Aufrufe an Podman. |
| S10.5 | S | Docker installiert, nicht gestartet. Podman läuft. | Die Aufrufe gehen an Podman. |
| S10.6 | S | `BOMBERMAN_ENGINE=podman`, Docker läuft. | Die Aufrufe gehen an Podman. |
| S10.7 | S | `BOMBERMAN_ENGINE=foo`. | Exit ungleich 0. Ausgabe „BOMBERMAN_ENGINE muss docker oder podman sein.“ |
| S10.8 | S | `stop.sh` mit Docker installiert, nicht gestartet, ohne Podman. | Exit 0 mit „Das Spiel läuft nicht.“ (Abschnitt 2, Stop ist idempotent). |
| E10.1 | E | `DOCKER_HOST` zeigt auf einen nicht vorhandenen Socket. Podman nicht im `PATH`. `build.sh` und `start.sh`. | Exit ungleich 0. Ausgabe enthält „Docker ist nicht gestartet“. |

### Architektur- und Dokumentationsprüfungen

| ID | Ebene | Prüfung | Erwartet |
|---|---|---|---|
| A1 | A (Game) | Bestehender Test `packages/game/test/architecture.test.ts` (A1 aus Spec 01), läuft auch mit `logic/socket-url.ts`. | Kein Import aus `backend`, `controller`, `workflow`. |
| A2 | A (Backend) | Bestehender Test `packages/backend/test/architecture.test.ts` (A2 aus Spec 01). | Keine Abhängigkeit auf ein Workspace-Paket. Die neue HTTP-Auslieferung braucht keine neue Abhängigkeit. |
| A3 | A (Backend) | Textprüfung der Quellen in `packages/backend/src`. | Importe nur aus relativen Modulen, `ws` und `node:*`. Kein Import aus `game`, `controller`, `workflow`. |
| A4 | A (Game) | Textprüfung von `packages/game/src/logic/socket-url.ts`. | Kein DOM-Zugriff und kein Import außer der Standardbibliothek. |
| A5 | A (Infrastruktur) | Textprüfung von `container/Dockerfile` und `.dockerignore`. | `.dockerignore` schließt `packages/workflow` aus, nicht `packages/controller`. Der Dockerfile enthält keine `COPY`- oder `ADD`-Zeile für `workflow`. Die Laufzeitstufe kopiert nur die Ausgabe von `packages/controller` nach `/app/controller`, keinen Quellcode. |

Hinweis zur Ausrichtung (Layout): Die Darstellung der Adressen in der Konsole ist nicht automatisiert prüfbar. Sie wird im Abnahmelauf gesichtet.

## 7. Konflikte, Annahmen und offene Fragen

**Konflikte (Story oder Dokumentation widersprechen sich)**

1. **Paket `controller` fehlt im Story-Kopf.** Die Story nennt `pakete: [backend, game]`. Der Container muss nach Root-Doku `/controller/` ausliefern, und die Lobby verlinkt im QR-Code darauf. Ohne Controller im Image wäre der Link tot. Entscheidung (mit dem Nutzer abgestimmt): Der Controller wird in diese Spezifikation aufgenommen. Er wird im Image gebaut und unter `/controller/` vom Backend ausgeliefert, ein Port, ein Image. Die Story selbst ist nicht geändert (offene Frage 1). Spec 02, Konflikt 1, ist damit für den Container erledigt.

**Keine Verstöße gegen Architekturregeln.** Backend bleibt ohne Abhängigkeit auf andere Pakete. Game importiert nichts neues. Kein Produktpaket importiert `workflow`. Die Infrastruktur liegt außerhalb der Produktpakete.

**Annahmen**

1. **Ein Image statt zwei.** Die Story spricht von „Container-Images“ im Plural. Gewählt wird ein Image mit beiden Teilen, passend zu „Ein Deployment“ der Root-Doku. Mit zwei Images wäre eine Abstimmung zwischen Containern nötig.
2. **Port 8080 fest.** Der Vite-Proxy des Game-Pakets nutzt diesen Standard bereits.
3. **Start baut immer.** Layer-Cache macht unveränderte Läufe schnell. Alternative: Build nur, wenn das Image fehlt. Die Alternative birgt das Risiko, ältere Quellen zu starten.
4. **Node 24 LTS im Image.** Ohne Prüfung der Laufzeit-Lebensdauer im Testlauf.
5. **Versionen der Engines:** Docker Engine ab 24.0 (bzw. Docker Desktop mit dieser Engine), Podman ab 5.0. Diese Werte sind nicht geprüft und stehen in der Root-Doku als Annahme. Der E-Lauf bestätigt oder korrigiert sie.
6. **Ein Spiel pro Rechner.** Fester Container-Name und fester Port.
7. **Verwendete Shell:** Bash auf macOS und Linux. Die Skripte nutzen keine Bash-4-Funktionen, damit das macOS-Standard-Bash läuft.
8. **Test-Runner:** `node:test` ist eingebaut, keine neue Abhängigkeit. Der Aufruf `npm run test:container` ergänzt das Root-`package.json`. Ob er in den Standard-`npm test` aufgenommen wird, ist offen (siehe Frage 4).
9. **Stop ist idempotent** und prüft alle verfügbaren Engines.
10. **Statische Auslieferung nur mit `GAME_DIST_DIR`.** Die Entwicklung über Vite bleibt unverändert.
11. **Produktkatalog im Bootstrap.** Der Start nutzt `PRODUCT_CATALOG`. Dieser ist laut Quellcode provisorisch (Story 01, offene Frage). Im Container zeigt die Einrichtung deshalb die Platzhalter-Level.

**Offene Fragen**

1. **Story-Kopf:** Die Story nennt weiterhin `pakete: [backend, game]`. Der Controller ist in dieser Spezifikation aufgenommen (Konflikt 1). Der Story-Kopf sollte um `controller` ergänzt werden. Das ändert die Story, nicht die Spezifikation. Bitte bestätigen oder die Story anpassen.
2. **Adressen als Pfade auf einem Port:** Die Story nennt „Adressen“ (Plural). Diese Spezifikation liefert Spieloberfläche, Health und WebSocket auf Port 8080 als Pfade. Bitte bestätigen, oder die Story um „zwei Ports“ ergänzen.
3. **Engine-Mindestversionen:** Annahme 5, bitte nach dem E-Lauf festschreiben.
4. **Ein Befehl für alle Tests:** Soll `test:container` in `npm test` (Root) aufgenommen werden? Ohne das läuft der Test nicht automatisch.
5. **Benutzerdokumentation:** Das Root-`README.md` ist für die Architekt-Rolle gesperrt. Die Befehle stehen in `ARCHITECTURE.md`. Ob die Implementierung ein `README.md` mit denselben Befehlen anlegt, entscheidet der Mensch.
6. **Testhilfe E2E-Build-Fehler (E2.1):** Eine Umgebungsvariable zum Umlenken des Dockerfile dient nur dem Test. Alternative: E2.1 entfällt, S2.1 deckt den Fehlerpfad ab. Bitte entscheiden.
7. **Entwurfsprotokoll fehlt.** Die Story verweist auf `.tmp/workflow/05-entwurf.md`. Das Verzeichnis `.tmp/workflow` existiert, die Datei ist nicht vorhanden. Es sind daher keine Entscheidungen aus dem Entwurf bekannt. Diese Spezifikation nimmt die Story als Grundlage.
8. **QR-Code bei `localhost`.** Der Container ist unter `localhost` erreichbar. Der QR-Code zeigt damit auf eine Adresse, die vom Handy nicht erreichbar ist (Spec 02, offene Frage 5). Ein Handy-Test braucht weiterhin LAN-IP oder Tunnel. Die Story fordert das nicht.
9. **Windows:** Die Skripte sind nicht für Windows ohne WSL vorgesehen. Bestätigung nötig, falls doch gewünscht.

## 8. Hinweise zur Architektur

- Die Befehle sind der einzige Weg, das Spiel im Container zu betreiben. Die Skripte kennen nur die Engine-Befehle und den Container-Namen, keine Spielregeln.
- Die Health-Abfrage läuft im Container. Der Host braucht dafür kein Werkzeug.
- Die HTTP-Schicht des Backends bleibt von der WebSocket-Schicht getrennt. Der Raumzustand sieht die HTTP-Auslieferung nicht.
- Die Auslieferung der Spieloberfläche durch das Backend ist eine Betriebsentscheidung. Die Spielregeln bleiben im Backend (Root-Regel).
