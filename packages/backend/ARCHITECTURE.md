# Architektur-Regeln: Backend-Paket

Das Backend ist der Server (Node, `ws`). Es hält den gesamten Spielzustand im Speicher, führt die Simulation aus und ist die einzige Quelle für Spielregeln. Das allgemeine Zielbild steht in der Root-`ARCHITECTURE.md`.

## 1. Abhängigkeiten und Grenzen

- Das Backend hängt von keinem anderen Paket ab. Es importiert nichts aus `game`, `controller` oder `workflow`.
- Spielregeln leben ausschließlich hier. Clients rendern nur, was das Backend sendet, und senden Intents oder Einstellungen zur Prüfung.
- Das Backend definiert die API. Die Clients bilden sie in eigenen Typen ab.

## 2. API (WebSocket, JSON)

Endpunkt: `/ws` (Annahme). Alle Nachrichten sind JSON mit einem Feld `type`.

Verwaltungsnachrichten gehen in beide Richtungen. Spielzustand und Spielevents gehen nur an den Display, nie an Controller.

### HTTP-Endpunkte (Story 05)

Neben dem WebSocket beantwortet der Server HTTP-Anfragen. Die Adressen sind fest (Port 8080 im Container).

| Methode | Pfad | Antwort |
|---|---|---|
| `GET`, `HEAD` | `/health` | `200`, `application/json`: `{"service":"bomberman","status":"ok"}`. Das Feld `service` unterscheidet das Spiel von anderen Diensten auf demselben Port. |
| `GET`, `HEAD` | `/` | `index.html` der Spieloberfläche. Nur wenn ein Verzeichnis für die Spieloberfläche konfiguriert ist (Abschnitt 7). |
| `GET`, `HEAD` | `/<datei>` | Datei aus diesem Verzeichnis, Content-Type nach Dateiendung. |
| andere Methoden | statische Pfade und `/health` | `405`. |
| Upgrade | `/ws` | WebSocket, wie oben beschrieben. |
| alle übrigen | | `404`. |

Pfade außerhalb des Verzeichnisses werden nie beantwortet, auch nicht bei kodierten Trennzeichen oder `..`.

### Einrichtung (Story 01)

**Display → Backend**

| Typ | Payload | Bedeutung |
|---|---|---|
| `setup.options.get` | – | Fordert Katalog und Standardwerte an. |
| `room.create` | `{ settings: { levelId: string \| null, itemCount: number, itemTypeIds: string[] } }` | Legt den Raum mit den Einstellungen an. |

**Backend → Display**

| Typ | Payload | Bedeutung |
|---|---|---|
| `setup.options` | `{ levels: [{id, name}], itemTypes: [{id, name}], itemCount: {min, max, default}, defaultItemTypeIds: string[] }` | Katalog und Standardwerte. |
| `room.created` | `{ roomCode: string, settings: RoomSettings }` | Raum ist angelegt. `roomCode` ist vierstellig. Die Einstellungen kommen unverändert zurück. |
| `error` | `{ code: "settings.invalid", reasons: [{ code, field }] }` | Einstellungen abgelehnt. Es entsteht kein Raum. |
| `error` | `{ code: "message.invalid" }` | Falsche Form der Nachricht. Es entsteht kein Raum. |

Gründe (`reasons[].code`), `field` ist `levelId`, `itemCount` oder `itemTypeIds`:

- `level-missing`: `levelId` fehlt oder ist `null`.
- `level-unknown`: `levelId` ist nicht im Katalog.
- `itemcount-invalid`: keine ganze Zahl oder außerhalb von `min..max`.
- `itemtype-unknown`: eine Item-Art ist nicht im Katalog.
- `itemtype-duplicate`: eine Item-Art kommt mehrfach vor.

`message.invalid` gilt für falsche Typen, zum Beispiel ein Level als Liste oder eine Anzahl als Text.

### Lobby und Beitritt (Story 02)

**Controller → Backend**

| Typ | Payload | Bedeutung |
|---|---|---|
| `room.join` | `{ roomCode: string, name: string }` | Tritt dem Raum mit diesem Code bei. |

**Backend → Controller**

| Typ | Payload | Bedeutung |
|---|---|---|
| `room.joined` | `{ slot: number, name: string, color: PlayerColor }` | Beitritt bestätigt. `name` ist getrimmt. |
| `error` | `{ code: "room.unknown" }` | Kein Raum mit diesem Code. |
| `error` | `{ code: "name.invalid" }` | Name nach dem Trimmen leer oder länger als 20 Zeichen. |
| `error` | `{ code: "room.full" }` | Alle 4 Slots sind belegt. |
| `error` | `{ code: "connection.role-taken" }` | Die Verbindung hat schon eine Rolle (Display oder Controller). |
| `error` | `{ code: "message.invalid" }` | Falsche Form, zum Beispiel `roomCode` als Zahl. |

Controller erhalten nie `lobby.updated`.

**Backend → Display**

| Typ | Payload | Bedeutung |
|---|---|---|
| `lobby.updated` | `{ players: Player[] }` | Vollständige Spielerliste, sortiert nach `slot`. Nach jedem Beitritt und jeder Trennung, ereignisgesteuert und nicht im Tick. |

Typen: `PlayerColor = { id: "red" | "blue" | "green" | "yellow", name: string, hex: string }`, `Player = { slot: 0..3, name: string, color: PlayerColor, connected: boolean }`.

Die Lobby-Nachrichten gehen nur über die Verbindung, die den Raum angelegt hat (Display) bzw. über die Verbindung, die beigetreten ist (Controller).

Reihenfolge der Prüfungen bei `room.join`: Form, Verbindungsrolle, Raum, Name, freier Slot. Die erste fehlschlagende Prüfung antwortet, der Zustand bleibt unverändert.

## 3. Datenmodell

**Katalog (Konfiguration, kein Laufzeitzustand)**

- `Level`: `{ id, name }`. Layout-Daten kommen mit Meilenstein 2.
- `ItemType`: `{ id, name }`. Effekte kommen in späteren Stories.
- `SetupCatalog`: `{ levels, itemTypes, itemCount: {min, max, default}, defaultItemTypeIds }`.
  - Level-IDs und Item-Art-IDs sind je eindeutig.
  - `min <= default <= max`.
  - Jede ID in `defaultItemTypeIds` steht in `itemTypes`.
  - Ein inkonsistenter Katalog bricht den Start des Backends mit einem Fehler ab.

**Laufzeit (Speicher)**

- `RoomSettings`: `{ levelId: string, itemCount: number, itemTypeIds: string[] }`.
  - `itemCount` ist eine ganze Zahl.
  - `itemTypeIds` behält die Reihenfolge und enthält keine Duplikate.
- `Room`: enthält `settings: RoomSettings` und `players: Player[]`. Die Räume liegen in `Map<roomCode, Room>`.
- `PlayerColor`: fester Katalog in Slot-Reihenfolge. Slot 0 Rot (`#E53935`), 1 Blau (`#1E88E5`), 2 Grün (`#43A047`), 3 Gelb (`#FDD835`). Produktwerte, Änderung nur im Katalog.
- `Player`: `{ slot: 0..3, name, color, connected }`. Der Name ist getrimmt und hat 1 bis 20 Zeichen. Der Slot ist eindeutig und wird in dieser Story nie freigegeben. Die Farbe ist der Katalogeintrag des Slots.
- `MAX_PLAYERS = 4`. Ein fünftes Handy bekommt `room.full`.

## 4. Validierung

- Die Prüfung der Einstellungen ist eine reine Funktion. Eingabe ist die Anfrage und der Katalog, Ausgabe ist gültig oder eine Liste von Gründen.
- Abgelehnte Anfragen verändern keinen Zustand. Ein Raum entsteht nur bei vollständig gültigen Einstellungen.
- Die Prüfung läuft im Backend, nicht im Client. Der Client darf Eingaben vorab begrenzen, das ersetzt die Prüfung nicht.

## 5. Verhalten

- Der Raum entsteht erst mit `room.create`. Das Öffnen des Displays und der Katalogabruf legen keinen Raum an.
- Die Einstellungen bleiben unverändert im Raum, bis der Raum endet.
- Der Raum ist an die Verbindung des Displays gebunden, der Display ist der Host. Das Beenden nach Timeout folgt der Root-`ARCHITECTURE.md`.
- Jede Verbindung hat genau eine Rolle: Display (nach `room.create`) oder Controller (nach `room.join`). Eine zweite Anfrage für eine vergebene Rolle wird mit `connection.role-taken` abgelehnt. Ein Raum wird nie still ersetzt.
- Beitritt: Slot ist der niedrigste freie Index, Farbe ist der Katalogeintrag des Slots.
- Trennung eines Controllers: `connected` wird `false`, der Slot bleibt belegt. Der Display erhält sofort ein `lobby.updated`.
- Ein erneutes `room.join` ohne Token ist ein neuer Beitritt mit neuem Slot. Der Wiederbeitritt über Token folgt in Story 04.

## 6. Tests

- Unit (Vitest): Validierung und Katalogprüfung mit injiziertem Testkatalog.
- Integration (Vitest): echter Server auf freiem Port mit WebSocket-Client. Prüft Nachrichten und den Speicherzustand.
- Die Testfixtures sind Testwerte und keine Produktwerte. Die Items in Schritt 1 sind offen.

## 7. Auslieferung und Start (Story 05)

**Konfiguration** (Umgebungsvariablen, nur für den Betrieb)
- `PORT`: Port, Standard 8080. Ungültige Werte (keine ganze Zahl von 1 bis 65535) brechen den Start mit Fehlermeldung ab.
- `HOST`: Schnittstelle, Standard alle Schnittstellen. Phones im selben Netz erreichen den Server so.
- `GAME_DIST_DIR`: Verzeichnis mit der gebauten Spieloberfläche. Ohne Angabe liefert das Backend keine Spieloberfläche aus und antwortet unter `/` mit 404. Ist das Verzeichnis gesetzt, aber ohne `index.html`, bricht der Start ab.

**Auslieferung**
- Die Spieloberfläche liegt im Container unter `/`. Das Backend liefert sie aus. Die Spieloberfläche verbindet sich mit `/ws` auf derselben Adresse.
- Der Controller hat in dieser Version keine Auslieferung (siehe Offene Punkte).

**Lebenszyklus**
- Bei `SIGTERM` oder `SIGINT` schließt das Backend den HTTP-Server und alle WebSocket-Verbindungen und beendet sich mit Exit 0. Ohne diesen Handler würde ein Container-Stopp nach dem Timeout hart beendet.
- Der Raumzustand existiert nur im Speicher. Ein Neustart verwirft ihn. Das ist gewollt (Story 05, AK8).

**Build**
- Der Build erzeugt lauffähige JavaScript-Dateien. Der Typecheck erzeugt weiterhin keine Ausgabe.
- Der Einstieg für den Betrieb nutzt den Produktkatalog. Dieser ist provisorisch (Story 01, offene Frage).

**Architekturregeln**
- Die HTTP-Auslieferung liegt im selben Modul wie der WebSocket-Endpunkt. Sie kennt weder Spielregeln noch Raumzustand.
- Keine neue Abhängigkeit. Die Auslieferung nutzt nur Node-Module und `ws`.

**Tests** (Spec 05, Abschnitt 6)
- Unit: Konfiguration (U6.1, U6.2).
- Integration: statische Auslieferung und Pfadprüfung (I5.1 bis I5.4), `/health` und Betrieb von `/ws` auf einem Port (I6.1), Startabbruch bei fehlender `index.html` (I6.2), Beendigung bei SIGTERM (I7.1), Neustart ohne Raumzustand (I8.1).
- Architektur: Importe in `src/` (A3).

## Offene Punkte

- Controller-Auslieferung unter `/controller/`: offen (Story 04, Konflikt 1 in `docs/specs/05-spiel-im-container-starten.md`).
- Item-Katalog Schritt 1 und Grenzen der Itemanzahl (Produktwerte). Siehe `docs/specs/01-spiel-einrichten.md`, Abschnitt 7.
- Wiederbeitritt über Session-Token und Slot-Freigabe nach Trennung: Story 04. Bis dahin belegt ein getrenntes Handy den Slot.
- Mindestzahl 2 Spieler und Start der Lobby: Story 03.
- Produktwerte der Farben: Vorschlag, Freigabe offen.
- Keine automatische Prüfung, dass die Typen des Game-Pakets zur API passen. Das bleibt bis zu einer Entscheidung über Vertragstests offen.
