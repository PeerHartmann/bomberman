# Spezifikation 02: Lobby mit QR-Code

- Story: `docs/stories/02-lobby-qr-code.md` (Kopf: Pakete `backend`, `game`)
- Phase: Spezifikation (Architekt)
- Betroffene Dokumentation: `ARCHITECTURE.md`, `packages/backend/ARCHITECTURE.md`, `packages/game/ARCHITECTURE.md`

## 1. Ziel und Abgrenzung

Nach „Weiter“ aus der Einrichtung zeigt der Bildschirm die Lobby. Sie enthält einen großen QR-Code, der auf die Controller-Seite mit dem Raumcode im Hash führt, den vierstelligen Raumcode, die Einstellungen des Raums und die beigetretenen Spieler mit Name und zugewiesener Farbe. Beitritte und Verbindungsverluste erscheinen sofort. Ein fünftes Handy wird abgewiesen.

Nicht Teil dieser Spezifikation:
- Spielstart und Mindestzahl von 2 Spielern (Story 03). Die Lobby hat in dieser Story noch keinen Start-Button.
- Wiederbeitritt über Session-Token und Verwaltung von Slots nach Verbindungsabbruch (Story 04). In dieser Story wird kein Slot freigegeben.
- Die Anzeige der Join-Fehler auf dem Handy (Story 04), außer dem Fehler „Raum ist voll“ (AK6, siehe Abschnitt 7, Konflikt 1).
- Spielzustand, Spielevents und Simulation.

## 2. Entscheidungen dieser Spezifikation

| Thema | Entscheidung | Begründung |
|---|---|---|
| Join-Schnittstelle | Controller sendet `room.join` mit Raumcode und Name. Das Backend antwortet mit `room.joined` oder `error`. | Die Lobby braucht Beitritte. Die Join-API gehört in die Backend-Doku, sonst ist AK3 bis AK6 nicht testbar. |
| Slot | Index 0 bis 3, vergeben als niedrigster freier Index beim Beitritt. | Stabile Kennung für Updates. Passt zu Reconnect in Story 04. |
| Farbe | Das Backend vergibt die Farbe fest über den Slot (Slot 0 = Rot, 1 = Blau, 2 = Grün, 3 = Gelb). Der Spieler wählt nur den Namen. | Story 02 sagt „zugewiesene Farbe“, Story 04 nennt nur die Namenseingabe. Die Root-Doku sagt „Name und Farbe wählen“. Das ist ein Widerspruch und wird in Abschnitt 7 benannt. |
| Farbwerte | Die Farbe kommt als Objekt `{id, name, hex}` vom Backend. Der Game-Client hält keine Farbliste. | Der Game-Client darf keine Listen enthalten (siehe `packages/game/ARCHITECTURE.md`). Die Farbwerte sind Produktwerte (Annahme, siehe Abschnitt 5). |
| Kapazität | Maximal 4 Spieler (`MAX_PLAYERS = 4`). Die Prüfung läuft im Backend. | Story 02 AK6. Root: 2–4 Spieler. |
| Trennung | Der Slot bleibt belegt, der Spieler wird als `connected: false` geführt. Kein Slot wird in Story 02 freigegeben. | Story 02 AK5 verlangt Aktualisierung, nicht Entfernen. Damit zählt ein getrenntes Handy weiter gegen die Kapazität. Story 04 entscheidet den Wiederbeitritt. |
| Lobby-Updates | Der Display erhält nach jeder Änderung die vollständige Spielerliste (`lobby.updated`). Die Nachricht ist ereignisgesteuert und wartet nicht auf einen Tick. | Idempotent, einfach zu testen, keine Deltas nötig. Die Lobby hat keinen Spielzustand, also keine Tick-Abhängigkeit. |
| Verbindungsrolle | Jede Verbindung hat genau eine Rolle: Display (nach `room.create`) oder Controller (nach `room.join`). Eine zweite Anfrage für eine Rolle, die schon vergeben ist, wird mit `connection.role-taken` abgelehnt. | Schließt die offene Frage aus Spec 01 („zweites `room.create`“). Ein Raum wird nie still ersetzt, weil dabei alle Spieler verloren gingen. |
| Beitritt-Route | Der Game-Client baut die QR-URL aus `window.location.origin` plus `/controller/#<Raumcode>`. Das Backend sendet keine URL. | Der Display wird vom selben Backend ausgeliefert. Wird er über Tunnel oder LAN-IP geöffnet, ist der Origin die vom Handy erreichbare Adresse. Keine Backend-Konfiguration nötig. |
| QR-Erzeugung | Bibliothek `qrcode` im Game-Paket. Der Renderer wird in `ui/` über eine injizierte Funktion angebunden, nicht global. | Tests können den Renderer ersetzen und die erzeugte URL prüfen. Die Bibliothek bleibt aus `logic/` heraus. |
| Name | Nach dem Trimmen 1 bis 20 Zeichen. Doppelte Namen sind erlaubt. | Story 02 sagt nichts zur Namensregel. Annahme, siehe Abschnitt 7. Story 04 kann sie präzisieren. |
| Wiederholter Join | Ein erneutes `room.join` ohne Token ist ein neuer Beitritt und belegt einen neuen Slot. | Ohne Token gibt es kein Wiedererkennen. Story 04 ändert das. Das Risiko ist in Abschnitt 7 benannt. |

## 3. Betroffene Bereiche

**backend**
- Raum (`Room`) erhält die Spielerliste `players` mit maximal 4 Einträgen.
- Neuer Teil der Verwaltung: Beitritt (Slot, Farbe, Name), Trennung, Snapshot an den Display.
- Verbindungsrolle: Die Verbindung, die den Raum angelegt hat, ist der Display. Controller-Verbindungen sind je Slot an den Raum gebunden.
- Farbkatalog (fest, Slot-Reihenfolge), Konstante `MAX_PLAYERS`.
- Neue Nachrichten: `room.join`, `room.joined`, `lobby.updated`, drei neue Fehlercodes, `connection.role-taken`.
- Eine Verbindungsrolle wird bei `room.create` gesetzt. Dieses Verhalten war bisher zustandslos (`handleClientMessage`) und braucht Verbindungskontext.

**game**
- Lobby-Ansicht (`ui/`) mit Raumcode, QR-Code, Einstellungen und Spielerliste. Ersetzt die Minimalansicht aus Story 01.
- `logic/`: reine Funktion für die QR-URL.
- `api/`: Typen für `lobby.updated`, `Player`, `PlayerColor` (eigene Kopie, kein Import aus `backend`), Validierung der eingehenden Nachricht.
- `main.ts` (Verdrahtung): Übergabe des Origins, des QR-Renderers und der Lobby-Updates an die Ansicht.
- Neue Abhängigkeit: `qrcode` in `packages/game/package.json`.

**controller, workflow**: nicht betroffen, abgesehen von der Join-Schnittstelle (Controller-Seite folgt in Story 04) und der Meldung „Raum ist voll“ (Konflikt 1, Abschnitt 7).

## 4. Schnittstellen

Transport: WebSocket, JSON mit Feld `type`. Alle Nachrichten sind Verwaltungsnachrichten. Spielzustand und Spielevents gehen nie an Controller. Der Endpunkt ist `/ws` (Annahme aus Spec 01).

### 4.1 Typen

```
PlayerColor: { id: "red" | "blue" | "green" | "yellow", name: string, hex: string }
Player:      { slot: 0 | 1 | 2 | 3, name: string, color: PlayerColor, connected: boolean }
```

### 4.2 Nachrichten (Story 02, zusätzlich zu Story 01)

**Display → Backend**: unverändert `setup.options.get`, `room.create`. Neu ist die Rollenprüfung bei `room.create` (Abschnitt 4.4).

**Controller → Backend**

| Typ | Payload | Bedeutung |
|---|---|---|
| `room.join` | `{ roomCode: string, name: string }` | Tritt dem Raum mit diesem Code bei. |

**Backend → Controller**

| Typ | Payload | Bedeutung |
|---|---|---|
| `room.joined` | `{ slot: number, name: string, color: PlayerColor }` | Beitritt bestätigt. `name` ist getrimmt. |
| `error` | `{ code: "room.unknown" }` | Kein Raum mit diesem Code. |
| `error` | `{ code: "name.invalid" }` | Name ist nach dem Trimmen leer oder länger als 20 Zeichen. |
| `error` | `{ code: "room.full" }` | Alle 4 Slots sind belegt. |
| `error` | `{ code: "connection.role-taken" }` | Diese Verbindung hat schon eine Rolle. |
| `error` | `{ code: "message.invalid" }` | Falsche Form, zum Beispiel `roomCode` als Zahl oder fehlendes `name`. |

Der Controller erhält kein `lobby.updated`.

**Backend → Display**

| Typ | Payload | Bedeutung |
|---|---|---|
| `lobby.updated` | `{ players: Player[] }` | Vollständige Spielerliste, sortiert nach `slot`. Wird nach jedem Beitritt und jeder Trennung gesendet. |

Ein Raum ohne Beitritte hat eine leere Liste. Der Display startet mit leerer Liste. Ein `lobby.updated` direkt nach `room.created` entfällt.

Die Einstellungen kommen weiterhin aus `room.created` und ändern sich in der Lobby nicht.

### 4.3 Reihenfolge der Prüfungen

Bei `room.join`, in dieser Reihenfolge. Die erste fehlschlagende Prüfung antwortet, der Zustand bleibt unverändert:

1. Form der Nachricht (`message.invalid`).
2. Verbindung hat keine Rolle (`connection.role-taken`).
3. Raum mit dem Code existiert (`room.unknown`). Ein Code, der nicht aus vier Ziffern besteht, zählt als unbekannt.
4. Name nach dem Trimmen 1 bis 20 Zeichen (`name.invalid`).
5. Freier Slot vorhanden (`room.full`).

Bei `room.create`: Verbindung hat schon eine Rolle (`connection.role-taken`), danach die Einstellungsprüfung aus Story 01.

### 4.4 Ablauf

1. Display sendet `room.create`. Der Raum entsteht, die Verbindung ist Display des Raums. Antwort `room.created`. Das Game-Paket wechselt in die Lobby mit leerer Spielerliste.
2. Die Lobby zeigt den QR-Code. Die URL ist `<origin>/controller/#<roomCode>`.
3. Controller öffnet die URL, sendet `room.join` mit Name. Backend vergibt den niedrigsten freien Slot und die zugehörige Farbe, speichert den Spieler, antwortet mit `room.joined` an den Controller und sendet `lobby.updated` an den Display.
4. Verliert der Controller die Verbindung, setzt das Backend `connected: false` für seinen Slot und sendet sofort `lobby.updated`. Der Slot bleibt belegt.
5. Ist der Raum voll, antwortet das Backend dem fünften Handy mit `room.full`. Der Display erhält nichts.

## 5. Datenmodell

**Backend**

- `PlayerColor`: Katalog im Backend, fest. Reihenfolge entspricht den Slots 0 bis 3.
  - Slot 0: `{id: "red", name: "Rot", hex: "#E53935"}`
  - Slot 1: `{id: "blue", name: "Blau", hex: "#1E88E5"}`
  - Slot 2: `{id: "green", name: "Grün", hex: "#43A047"}`
  - Slot 3: `{id: "yellow", name: "Gelb", hex: "#FDD835"}`
  - Die Werte sind Produktvorschläge (Annahme, Abschnitt 7). Änderung nur im Katalog.
- `MAX_PLAYERS = 4`.
- `Player`: `{ slot: 0..3, name: string, color: PlayerColor, connected: boolean }`.
  - `name` ist getrimmt, 1 bis 20 Zeichen.
  - `slot` ist eindeutig innerhalb des Raums. Ein Slot wird in Story 02 nie freigegeben.
  - `color` ist der Katalogeintrag für den Slot, nicht frei gewählt.
- `Room`: `{ roomCode, settings: RoomSettings, players: Player[] }`.
  - `players` hat höchstens 4 Einträge, sortiert nach `slot`.
  - Laufzeitbezug (nicht Teil der API): Display-Verbindung des Raums, Controller-Verbindung je Slot. Beides nur im Speicher.
- Ein Raum existiert weiterhin nur mit gültigen Einstellungen (Story 01).

**Game (nur Ansichtszustand)**

- `LobbyPlayer` und `PlayerColor` als eigene Typen, spiegeln die API.
- Die Spielerliste kommt vollständig aus `lobby.updated`. Der Client rechnet nichts daraus, außer der Darstellung.

## 6. Testplan je Akzeptanzkriterium

**Testebenen** (wie Spec 01)

- **U** Unit, Backend: reine Funktionen (Namensprüfung, Slot- und Farbvergabe, Snapshot, Trennung), Vitest.
- **I** Integration, Backend: echter Server auf freiem Port, WebSocket-Clients (ein Display, mehrere Controller), Vitest.
- **L** Logik, Game: `buildJoinUrl`, ohne DOM, Vitest.
- **K** Komponente, Game: Lobby mit jsdom, QR-Renderer und API-Client gemockt.
- **A** Architektur: statische Prüfung über Tests.
- **C** Controller: nicht in diesem Lauf (Konflikt 1).

**Testfixtures**

- Backend: Raumcode `4711` über injizierten Code-Generator. Testkatalog aus Spec 01 (`lvl-a`, `lvl-b`, Items `item-x/y/z`). Namen `Ada`, `Ben`, `Cem`, `Dora`, `Eli`. Farben kommen aus dem echten Katalog, weil sie Produktwerte sind und in den Tests nur auf Reihenfolge und Eindeutigkeit geprüft werden.
- Game: Optionen mit `lvl-c` und anderen Grenzen, Raumcode `4711`, Origin `https://spiel.example`, QR-Renderer als Fake, der eine feste Daten-URL liefert.

**Hinweis zur Ausrichtung:** Die Größe des QR-Codes (AK1, „groß“) ist nicht automatisiert prüfbar. Sie wird bei der Sichtprüfung in der Pause kontrolliert.

### AK1: Nach „Weiter“ erscheint die Lobby mit großem QR-Code und vierstelligem Raumcode

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| K1.1 | K | Lobby mit Raumcode `4711` und Fake-Renderer, der `data:image/svg+xml,...` liefert. | Raumcode-Text `4711` ist sichtbar. Ein Bildelement mit der gelieferten Daten-URL und einem nicht leeren `alt`-Text ist vorhanden. |
| K1.2 | K | Renderer schlägt fehl. | Raumcode `4711` bleibt sichtbar. Der Text „QR-Code konnte nicht erzeugt werden“ ist sichtbar. |
| I1.1 | I | `room.create` mit gültigen Einstellungen, danach `room.join` mit dem zurückgegebenen Code. | Der Code aus `room.created` ist vierstellig und führt zu einem Beitritt. |

### AK2: Der QR-Code führt auf die Controller-Seite mit Raumcode im Hash

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| L2.1 | L | `buildJoinUrl("https://spiel.example", "4711")`. | `https://spiel.example/controller/#4711` |
| L2.2 | L | `buildJoinUrl("http://192.168.0.20:5173", "0042")`. | `http://192.168.0.20:5173/controller/#0042`. Die führende Null bleibt erhalten. |
| K2.1 | K | Lobby mit Origin `https://spiel.example` und Raumcode `4711`. | Der Renderer wurde genau einmal mit `https://spiel.example/controller/#4711` aufgerufen. |

### AK3: Jeder beigetretene Spieler wird mit Name und zugewiesener Farbe angezeigt

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| U3.1 | U | Namen `"  Ada "`, `""`, `"   "`, 20 Zeichen, 21 Zeichen. | `"  Ada "` ergibt `Ada`. Leer und nur Leerzeichen: `name.invalid`. 20 Zeichen gültig, 21 Zeichen: `name.invalid`. |
| U3.2 | U | Slot 0 bis 3. | Jeder Slot bekommt den Katalogeintrag an seiner Position. Die vier Farben sind verschieden. |
| U3.3 | U | Zwei Spieler in beliebiger Einfügereihenfolge. | Snapshot ist nach `slot` sortiert und enthält nur `slot`, `name`, `color`, `connected`. |
| I3.1 | I | Display mit Raum `4711`. Controller `Ada`, dann `Ben` per `room.join`. | `room.joined` an Ada: `slot 0`, `Rot`. An Ben: `slot 1`, `Blau`. Der Display erhält zwei `lobby.updated`, das zweite enthält beide Spieler in Slot-Reihenfolge. |
| I3.2 | I | `room.join` mit Code `9999`. | `error room.unknown`. Der Display erhält kein `lobby.updated`. Der Raum bleibt unverändert. |
| I3.3 | I | `room.join` mit Name `"   "`. | `error name.invalid`. Kein `lobby.updated`, Raum unverändert. |
| I3.4 | I | Controller tritt bei. | Der Controller erhält `room.joined` und sonst keine Nachricht. Er erhält kein `lobby.updated` (Regel: Spielzustand und Lobby nie an Controller). |
| K3.1 | K | Lobby mit Spielerliste: `Ada` (Slot 0, Rot, `#E53935`), `Ben` (Slot 1, Blau, `#1E88E5`). | Beide Namen sind sichtbar. Die Farbnamen „Rot“ und „Blau“ sind sichtbar. Die Farbmarkierung trägt den gelieferten `hex`-Wert. |
| K3.2 | K | Zweites `lobby.updated` mit drei Spielern. | Die Liste zeigt genau drei Einträge. Es gibt keine Dubletten. |

### AK4: Einstellungen sind in der Lobby sichtbar

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| K4.1 | K | Lobby mit Settings `{levelId: "lvl-c", itemCount: 7, itemTypeIds: ["item-y", "item-z"]}` und Optionen mit Namen. | Level-Name aus den Optionen, nicht die ID. Anzahl `7`. Die Namen von `item-y` und `item-z` in dieser Reihenfolge. |
| K4.2 | K | Settings mit `itemTypeIds: []`. | Der Wert für Item-Arten ist „keine“. |
| I4.1 | I | Zwei Beitritte und eine Trennung nach `room.create` mit Settings `{lvl-b, 7, [item-z, item-y]}`. | Die Einstellungen im Raum sind unverändert. Der Raum entspricht der Antwort aus `room.created`, einschließlich Reihenfolge. |

### AK5: Beitritt oder Verbindungsverlust werden in der Lobby sofort angezeigt

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| U5.1 | U | Spielerliste mit zwei Spielern, dann Trennung von Slot 1. | Slot 1 hat `connected: false`. Slot 0 bleibt unverändert. Der Eintrag bleibt in der Liste. |
| I5.1 | I | Display verbunden, Controller tritt bei. | Der Display erhält `lobby.updated` innerhalb von 250 ms nach `room.joined`. Die Nachricht wird ereignisgesteuert gesendet, nicht im Tick. Die Obergrenze verhindert Flakiness. |
| I5.2 | I | Controller mit Slot 0 trennt die Verbindung. | Der Display erhält `lobby.updated` mit Slot 0 `connected: false`, Slot 1 unverändert. |
| I5.3 | I | Nach Trennung von Slot 0 tritt ein neues Handy bei. | Das neue Handy bekommt Slot 2, nicht Slot 0. Der getrennte Slot bleibt belegt. |
| K5.1 | K | `lobby.updated` mit einem Eintrag `connected: false`. | Der Eintrag ist sichtbar und trägt den Text „getrennt“. Er wird nicht entfernt. |
| K5.2 | K | Zwei aufeinanderfolgende `lobby.updated`-Nachrichten. | Die Lobby wird aktualisiert, ohne neu gemountet zu werden. Das Container-Element bleibt dasselbe. |

### AK6: Maximal 4 Spieler, das fünfte Handy bekommt „Raum ist voll“

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| U6.1 | U | Slotvergabe bei 3 belegten Slots, dann bei 4 belegten. | Bei 3: Slot 3 frei. Bei 4: Ergebnis „voll“. |
| I6.1 | I | Display, dann vier Controller `Ada`, `Ben`, `Cem`, `Dora`. Danach ein fünfter Controller `Eli`. | Die vier erhalten Slots 0 bis 3 mit vier verschiedenen Farben. Der fünfte erhält `error room.full`. Der Display hat weiter vier Einträge. Der Raum bleibt unverändert. |
| I6.2 | I | Vier Beitritte, dann Trennung von Slot 2, dann fünfter Controller. | `error room.full`. Der getrennte Slot bleibt belegt. |
| C6.1 | C | Controller erhält `room.full`. | Die Meldung „Raum ist voll“ ist sichtbar. **Nicht in diesem Lauf: Paket `controller` fehlt im Story-Kopf (Konflikt 1).** |

### Zusätzlich: Verbindungsrollen (Abschnitt 4.3)

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| I7.1 | I | Display legt Raum an, sendet danach erneut `room.create`. | `error connection.role-taken`. Der Raum bleibt der erste. Die Raum-Map enthält einen Raum. |
| I7.2 | I | Controller tritt bei, sendet danach erneut `room.join`. | `error connection.role-taken`. Der Spieler erscheint nur einmal. |
| I7.3 | I | `room.join` auf einer Verbindung, die noch keine Rolle hat, mit `roomCode: 4711` (Zahl). | `error message.invalid`. Der Zustand bleibt unverändert. |

### Architekturprüfungen

| ID | Ebene | Prüfung | Erwartet |
|---|---|---|---|
| A1 | A (Game) | Statische Prüfung der Importe in `packages/game/src`. | Kein Import aus `@bomberman/backend`, `packages/backend` oder `packages/workflow` (wie Spec 01). |
| A2 | A (Backend) | `packages/backend/package.json`. | Keine Abhängigkeit auf ein Workspace-Paket. Keine QR-Bibliothek. |
| A3 | A (Game) | Quellcode der Lobby. | Keine Level- oder Item-Listen. Keine Farbwerte im Lobby-Code. Farben kommen aus `color.hex`. |
| A4 | A (Game) | `qrcode` in `packages/game/package.json` und Importe. | Die Bibliothek steht nur im Game-Paket. Sie wird nur in `ui/` importiert, nicht in `logic/`. |
| A5 | A (Game) | Suche nach ausgehenden Nachrichten im Game-Quellcode. | Kein Versand von `room.join`. Kapazitätsprüfung (Maximum 4) existiert nur im Backend. |

## 7. Konflikte, Annahmen und offene Fragen

**Konflikte (Story oder Dokumentation widerspricht sich)**

1. **Paket `controller` fehlt im Story-Kopf.** Die Story nennt `pakete: [backend, game]`. AK2 verweist auf `packages/controller/ARCHITECTURE.md`. AK6 verlangt die Meldung „Raum ist voll“ auf dem Handy, also im Controller. Diese Spezifikation plant den Controller-Teil als C6.1, führt ihn aber nicht aus. Entscheidung durch den Menschen: `controller` in den Story-Kopf aufnehmen, oder die Handy-Meldung in Story 04 verschieben. Der Story-Kopf ist schreibgeschützt und wird nicht geändert.
2. **Farbe: „zugewiesen“ oder „gewählt“.** Story 02 sagt „zugewiesene Farbe“, Story 04 nennt nur die Namenseingabe. `ARCHITECTURE.md` (Root, Komponenten, Controller) sagte „Name und Farbe wählen“. Die Spezifikation folgt den Stories. Die Zeile wurde angepasst (siehe Abschnitt 8).

**Annahmen**

1. **Namensregel:** 1 bis 20 Zeichen nach dem Trimmen, doppelte Namen erlaubt. Story 04 darf das präzisieren.
2. **Farbwerte:** Die vier Farben sind Produktvorschläge (Abschnitt 5). Änderung nur im Katalog.
3. **Kein Slot-Freigeben in Story 02:** Ein getrennter Spieler bleibt belegt, bis der Raum endet. Das ist die sicherste Lösung für Story 04 (Wiederbeitritt).
4. **Keine Raumphase:** Beitritt ist in dieser Story immer möglich, solange der Raum existiert. Eine Lobby-Phase kommt mit Story 03.
5. **QR-Origin:** Der Display muss über die vom Handy erreichbare Adresse geöffnet sein (Tunnel oder LAN-IP), wie in der Root-Verifikation vorgesehen.

**Offene Fragen**

1. **„Raum nach Schließen der Lobby wieder beitretbar?“** (Story 02, offen). Story 03 AK4 beantwortet den Fall „nach dem Start“ bereits mit „nein“. Ein Vorschlag für Story 03: Nach dem Start ist kein Beitritt mehr möglich, der Raum bleibt bis zum Timeout bestehen. Diese Spezifikation trifft dazu keine Entscheidung.
2. **Verhalten bei Display-Verbindungsabbruch in der Lobby.** Nicht in Story 02. Der Raum endet nach Timeout (Root). Der Timeout-Wert ist offen.
3. **Wiederbeitritt und Slot-Freigabe** (Story 04). Bis dahin belegt ein getrenntes Handy den Slot. Ein Handy, das ohne Token erneut beitritt, bekommt einen neuen Slot. Bei vier Beitritten und einem Neustart eines Handys kann die Lobby also voll werden, ohne dass alle Spieler anwesend sind. Das ist das größte offene Risiko vor Story 04.
4. **Lobby-Trennung als Anzeige:** Ob „getrennt“ nach einer Zeit ausgegraut oder entfernt wird, ist offen.
5. **QR bei lokalem Aufruf:** Wird der Display über `localhost` geöffnet, zeigt der QR-Code auf `localhost` und ist vom Handy nicht erreichbar. Eine Konfiguration der öffentlichen Adresse wäre später nötig.

## 8. Hinweise zur Architektur

- Die Join-Regeln (Slot, Kapazität, Namensprüfung, Rollen) liegen im Backend. Der Game-Client zeigt nur die Liste an.
- Die Typen im Game-Paket sind eigene Kopien. Abweichungen zwischen Backend und Game fangen die Tests I3.1 und K3.1 mit identischen Beispielen ab.
- Die Farbwerte sind Daten im Backend. Der Game-Client hat keine Farbliste (A3).
- Die Zeile „Name und Farbe wählen“ wurde in `ARCHITECTURE.md` (Root, Abschnitt Komponenten, Controller) auf „Name eingeben“ angepasst. Die Farbe kommt vom Backend. `packages/controller/ARCHITECTURE.md` enthält keinen Widerspruch und bleibt unverändert.
