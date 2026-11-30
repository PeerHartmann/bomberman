# Spezifikation 01: Spiel einrichten

- Story: `docs/stories/01-spiel-einrichten.md` (Pakete: `backend`, `game`)
- Phase: Spezifikation (Architekt)
- Betroffene Dokumentation: `ARCHITECTURE.md`, `packages/backend/ARCHITECTURE.md`, `packages/game/ARCHITECTURE.md`

## 1. Ziel und Abgrenzung

Vor dem Spielstart wählt die Person am Bildschirm das Level, die Anzahl der Items und die Item-Arten. „Weiter“ legt im Backend einen Raum mit diesen Einstellungen an und öffnet die Lobby (Story 02). Die Einstellungen liegen danach im Raum und werden in der Lobby angezeigt.

Nicht Teil dieser Spezifikation: Inhalt und Darstellung der Lobby (Story 02), Spielstart (Story 03), Level-Layouts und Item-Effekte (Meilenstein 2), Level-Vorschau (offen, siehe Abschnitt 7).

## 2. Betroffene Bereiche

**backend**
- Katalog der wählbaren Level und Item-Arten sowie Standardwerte und Grenzen für die Itemanzahl. Der Katalog ist Konfiguration im Backend, nicht im Game-Paket.
- Validierung der Raum-Einstellungen. Sie ist zentral und liegt im Backend, weil Spielregeln ausschließlich dort leben.
- Raum (`Room`) hält die Einstellungen.
- Zwei API-Nachrichten: Katalog abfragen, Raum mit Einstellungen anlegen.

**game**
- Einrichtungs-Screen als erste Ansicht nach dem Öffnen.
- Entwurf der Auswahl im Client (nur Ansichtszustand).
- Weiter-Sperre ohne gewähltes Level. Diese Sperre ist Eingabeführung. Maßgeblich bleibt die Prüfung im Backend.
- Übergabe der Einstellungen an die Lobby.

**controller, workflow**: nicht betroffen.

Schichten im Game-Paket wie im Controller: `api/` (WebSocket, Nachrichten), `logic/` (Entwurf, Gating), `ui/` (Screen). Das Game-Paket hält eigene Typen der API und importiert nichts aus `backend`.

## 3. Schnittstellen

Transport: WebSocket mit JSON-Nachrichten. Alle Nachrichten in dieser Story sind Verwaltungsnachrichten. Spielzustand geht nicht an den Display-Client, und Controller sind nicht beteiligt. Der WebSocket-Endpunkt ist `/ws` (Annahme, die Pfadwahl ist im Backend-Doc dokumentiert).

**Display → Backend**

| Typ | Payload | Bedeutung |
|---|---|---|
| `setup.options.get` | – | Fordert Katalog und Standardwerte an. |
| `room.create` | `{ settings: { levelId: string \| null, itemCount: number, itemTypeIds: string[] } }` | Legt den Raum mit den Einstellungen an. |

**Backend → Display**

| Typ | Payload | Bedeutung |
|---|---|---|
| `setup.options` | `{ levels: [{id, name}], itemTypes: [{id, name}], itemCount: {min, max, default}, defaultItemTypeIds: string[] }` | Katalog und Standardwerte. |
| `room.created` | `{ roomCode: string, settings: RoomSettings }` | Raum angelegt. `roomCode` ist vierstellig. Die Einstellungen kommen unverändert zurück. |
| `error` | `{ code: "settings.invalid", reasons: [{ code, field }] }` | Einstellungen abgelehnt. Es wird kein Raum angelegt. |
| `error` | `{ code: "message.invalid" }` | Nachricht hat die falsche Form. Es wird kein Raum angelegt. |

Gründe für `settings.invalid` (`reasons[].code`, `field` in `levelId`, `itemCount`, `itemTypeIds`):

| Code | Bedeutung |
|---|---|
| `level-missing` | `levelId` fehlt oder ist `null`. |
| `level-unknown` | `levelId` ist nicht im Katalog. |
| `itemcount-invalid` | Keine ganze Zahl oder außerhalb von `min..max`. |
| `itemtype-unknown` | Eine Item-Art ist nicht im Katalog. |
| `itemtype-duplicate` | Eine Item-Art kommt mehrfach vor. |

`message.invalid` gilt für falsche Typen, zum Beispiel Level als Liste, Anzahl als Text oder fehlendes `settings`-Objekt.

## 4. Ablauf

1. Das Game-Paket öffnet sich und zeigt den Einrichtungs-Screen. Der Display-Client öffnet die WebSocket-Verbindung und sendet `setup.options.get`. Bis die Antwort da ist, ist „Weiter“ gesperrt.
2. Die Antwort setzt den Entwurf: `levelId = null`, `itemCount = default`, `itemTypeIds = defaultItemTypeIds`.
3. Die Person wählt Level, Anzahl und Arten. Das passiert nur im Client. Während der Auswahl geht keine Nachricht an das Backend.
4. „Weiter“ ist nur aktiv, wenn ein Level gewählt ist. Der Klick sendet `room.create` mit dem Entwurf.
5. Das Backend validiert. Bei Erfolg legt es den Raum an, speichert die Einstellungen und antwortet mit `room.created`. Das Game-Paket wechselt in die Lobby und übergibt Raumcode und Einstellungen.
6. Bei `error` bleibt das Game-Paket im Einrichtungs-Screen, zeigt die Meldung und behält den Entwurf.

Der Raum entsteht erst mit `room.create`. Beim bloßen Öffnen oder Einrichten existiert noch kein Raum. Der Raum ist an die Verbindung des Displays gebunden, der Display ist der Host (siehe Root-`ARCHITECTURE.md`). Die Einstellungen liegen nur im Speicher, es gibt keine Persistenz.

## 5. Datenmodell

**Backend (Speicher, Katalog als Konfiguration)**

- `Level`: `{ id: string, name: string }`. Layout-Daten kommen mit Meilenstein 2.
- `ItemType`: `{ id: string, name: string }`. Effekte kommen in späteren Stories.
- `SetupCatalog`: `{ levels: Level[], itemTypes: ItemType[], itemCount: { min: number, max: number, default: number }, defaultItemTypeIds: string[] }`.
  - Konsistenzregeln: Level-IDs und Item-Art-IDs sind je eindeutig. `min <= default <= max`. Jede ID in `defaultItemTypeIds` steht in `itemTypes`. Ein inkonsistenter Katalog verhindert den Start des Backends mit einem Fehler.
- `RoomSettings`: `{ levelId: string, itemCount: number, itemTypeIds: string[] }`.
  - `itemCount` ist eine ganze Zahl.
  - `itemTypeIds` behält die Reihenfolge der Anfrage bei und enthält keine Duplikate.
- `Room` erhält das Feld `settings: RoomSettings`. Der Raum ist ein Eintrag in `Map<roomCode, Room>`.

**Game-Paket (nur Ansichtszustand)**

- `SetupDraft`: `{ levelId: string | null, itemCount: number, itemTypeIds: string[] }`.
- Katalog aus `setup.options`: Listen und Grenzen werden nicht im Client fest codiert.

## 6. Testplan je Akzeptanzkriterium

**Testebenen**

- **U** Unit, Backend: reine Validierungsfunktion und Katalogprüfung, Vitest.
- **I** Integration, Backend: echter Server auf freiem Port, WebSocket-Client, Raum-Map im Speicher. Vitest.
- **L** Logik, Game: Entwurfslogik ohne DOM, Vitest.
- **K** Komponente, Game: Einrichtungs-Screen mit Vitest und jsdom. Der API-Client ist gemockt.
- **A** Architektur, Game und Backend: statische Prüfung über Tests.

**Testfixtures**

- Backend-Tests injizieren einen eigenen Testkatalog: Level `lvl-a`, `lvl-b`. Item-Arten `item-x`, `item-y`, `item-z`. `itemCount`: `min 1`, `max 10`, `default 5`. `defaultItemTypeIds: [item-x]`. Das sind Testwerte, keine Produktwerte.
- Game-Tests verwenden Optionen mit anderen IDs (`lvl-c`) und anderen Grenzen. So zeigt sich, dass nichts fest codiert ist.
- Der Raumcode in Testfixtures ist `4711`.

### AK1: Der Einrichtungs-Screen ist die erste Ansicht nach dem Öffnen des Game-Pakets

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| T1.1 | K | Game mounten, API-Client antwortet nie auf `setup.options.get`. | Einrichtungs-Screen ist sichtbar. Lobby und Spielfeld sind nicht im DOM. |
| T1.2 | K | Game mounten, Optionen kommen an. | Einrichtungs-Screen ist sichtbar. Es wurde kein `room.create` gesendet. |
| T1.3 | I | WebSocket-Verbindung öffnen, Katalog anfragen, kein Weiter. | Server erhält nur `setup.options.get`. Die Raum-Map bleibt leer. |

### AK2: Genau ein Level aus einer Liste wählbar

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| U2.1 | U | `levelId: "lvl-a"`, übrige Felder gültig. | Gültig. |
| U2.2 | U | `levelId: "lvl-unbekannt"`. | `settings.invalid`, Grund `level-unknown`, Feld `levelId`. |
| U2.3 | U | `levelId: null` und Feld `levelId` fehlend (zwei Fälle). | `settings.invalid`, Grund `level-missing`, Feld `levelId`. |
| U2.4 | U | `levelId: ["lvl-a", "lvl-b"]`. | `message.invalid`. Mehrere Level sind nicht möglich. |
| K2.1 | K | Optionen mit `lvl-a`, `lvl-b`. Klick auf `lvl-a`, dann auf `lvl-b`. | Beide Level werden als Liste angezeigt. Nur `lvl-b` ist gewählt. |
| K2.2 | K | Optionen mit nur `lvl-c`. | Genau `lvl-c` wird angezeigt. Keine festen Level im Client. |
| I2.1 | I | `room.create` mit `levelId: ["lvl-a","lvl-b"]`. | `error: message.invalid`. Keine Raum-Anlage. |

### AK3: Anzahl der Items auf dem Spielfeld einstellbar

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| U3.1 | U | `itemCount` 1, 5, 10 (Testgrenzen und Standard). | Gültig. |
| U3.2 | U | `itemCount` 0 und 11. | `settings.invalid`, Grund `itemcount-invalid`, Feld `itemCount`. |
| U3.3 | U | `itemCount` 2.5 und `"5"`. | 2.5: `itemcount-invalid`. `"5"`: `message.invalid`. |
| L3.1 | L | Entwurf mit `itemCount` 10, Erhöhung. Entwurf mit 1, Verringerung. | Der Wert bleibt bei 10 bzw. 1 stehen, er verlässt also nie `min..max`. |
| L3.2 | L | Entwurf aus Optionen mit `default 5`. | `itemCount` ist 5. |
| I3.1 | I | `room.create` mit `itemCount: 0`. | `settings.invalid`, Grund `itemcount-invalid`. Keine Raum-Anlage. |

### AK4: Art der Items wählbar, Mehrfachauswahl möglich

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| U4.1 | U | `itemTypeIds: []`. | Gültig (Annahme, siehe Abschnitt 7). |
| U4.2 | U | `itemTypeIds: ["item-z", "item-x"]`. | Gültig. Reihenfolge bleibt erhalten. |
| U4.3 | U | `itemTypeIds: ["item-x", "item-unbekannt"]`. | `settings.invalid`, Grund `itemtype-unknown`, Feld `itemTypeIds`. |
| U4.4 | U | `itemTypeIds: ["item-x", "item-x"]`. | `settings.invalid`, Grund `itemtype-duplicate`. |
| L4.1 | L | Entwurf mit `[item-x]`. Umschalten `item-y` an, dann `item-x` aus. | Ergebnis `[item-y]`. Mehrere Arten sind gleichzeitig möglich. |
| K4.1 | K | Optionen mit drei Arten und `defaultItemTypeIds: [item-x]`. | Alle drei Arten werden als Checkboxen angezeigt. Nur `item-x` ist vorausgewählt. |
| K4.2 | K | Klick auf `item-y` und `item-z` zusätzlich zu `item-x`. | Alle drei sind markiert. Die spätere Anfrage enthält alle drei. |

### AK5: „Weiter“ führt zur Lobby, Einstellungen bleiben erhalten

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| L5.1 | L | Entwurf: `lvl-b`, `7`, `[item-y, item-z]`. Anfrage bauen. | Payload entspricht dem Entwurf exakt. |
| K5.1 | K | Entwurf wie L5.1, Klick auf „Weiter“. Antwort `room.created` mit `4711` und den Einstellungen. | Genau ein `room.create` mit dem Entwurf wurde gesendet. Lobby ist sichtbar. Die Lobby hat Raumcode `4711` und die Einstellungen aus der Antwort. |
| K5.2 | K | Antwort `error: settings.invalid`. | Der Screen bleibt Einrichtung. Der Entwurf ist unverändert. Eine Fehlermeldung ist sichtbar. |
| I5.1 | I | `room.create` mit gültigen Einstellungen (`lvl-b`, `7`, `[item-z, item-y]`). | `room.created` mit vierstelligem `roomCode`. `settings` sind identisch zur Anfrage, einschließlich Reihenfolge. Die Raum-Map enthält denselben Stand. |
| I5.2 | I | `room.create` mit ungültigen Einstellungen. | Fehler. Die Raum-Map bleibt unverändert. |

### AK6: Ohne gewähltes Level nicht weiter, Standardwerte vorhanden

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| L6.1 | L | Entwurf direkt nach Optionen. | `levelId` ist `null`. „Weiter“ ist nicht freigegeben. |
| L6.2 | L | Entwurf nach Wahl von `lvl-a`. | „Weiter“ ist freigegeben. |
| K6.1 | K | Ohne Level auf „Weiter“ klicken. | Es wird kein `room.create` gesendet. |
| K6.2 | K | Optionen kommen nicht an (Fehler oder Timeout). | „Weiter“ ist gesperrt. Eine Fehlermeldung ist sichtbar. |
| K6.3 | K | Level `lvl-a` wählen, Standardwerte nicht ändern, „Weiter“. | Gesendet wird `itemCount: 5` und `itemTypeIds: [item-x]`. |
| U6.1 | U | `room.create` ohne Feld `levelId`. | `settings.invalid`, Grund `level-missing`. |
| I6.1 | I | `setup.options` abrufen. | `itemCount.default` liegt in `min..max`. `defaultItemTypeIds` sind Teilmenge von `itemTypes`. |
| U6.2 | U | Testkatalog mit `default` außerhalb `min..max` bzw. unbekannter Standardart. | Katalogprüfung schlägt fehl. Der Start wird abgebrochen. |

### Architekturprüfungen

| ID | Ebene | Prüfung | Erwartet |
|---|---|---|---|
| A1 | A (Game) | Statische Prüfung der Importe in `packages/game/src`. | Kein Import aus `@bomberman/backend`, `packages/backend` oder `packages/workflow`. |
| A2 | A (Backend) | `packages/backend/package.json`. | Keine Abhängigkeit auf ein anderes Workspace-Paket. |
| A3 | A (Game) | Quellcode des Einrichtungs-Screens. | Keine Level- oder Item-Listen im Code. Keine Standardwerte außer dem Ausgangszustand des Entwurfs, der aus `setup.options` kommt. |

## 7. Annahmen und offene Fragen

**Annahmen, die diese Spezifikation trifft**

1. **Standardwerte.** Der Satz „Ohne gewähltes Level kann ich nicht weiter. Es gibt einen Standardwert für die Einstellungen“ wird so gelesen: Für das Level gibt es keinen Standard, für Anzahl und Arten schon.
2. **Leere Item-Auswahl.** Eine leere Liste ist gültig. Die Story sagt dazu nichts. Sollte sie verboten sein, ändern sich U4.1 und ein Gate im Game-Paket.
3. **Raum-Anlage bei „Weiter“.** Der Raum entsteht mit `room.create` beim Weiter aus der Einrichtung, nicht beim Öffnen. Das passt zu „Lobby erstellt Raum“ aus dem Root-Dokument.
4. **Verbindung.** Der Display-Client hält die WebSocket-Verbindung ab dem Öffnen. Die Raum-Bindung an diese Verbindung folgt dem Root-Dokument.

**Offene Fragen (blockieren das Design nicht, wohl aber die Produktwerte)**

1. **Items in Schritt 1** (aus der Story). Der Katalog ist Daten. Die Tests verwenden Testwerte. Die echte Liste muss vor der Implementierung im Katalog stehen.
2. **Level-Liste** (Inhalt). Die API hat nur `id` und `name`. Layout kommt mit Meilenstein 2.
3. **Vorschau der Level** (aus der Story). Diese Spezifikation enthält keine Vorschau-Daten. Eine spätere Erweiterung wäre ein optionales Feld am Level.
4. **Grenzen der Anzahl** (`min`, `max`, `default`). Die Produktwerte fehlen. Möglicherweise hängt die Obergrenze vom Level ab (Feldgröße). Diese Spezifikation sieht globale Grenzen vor.
5. **Zweites `room.create` auf derselben Verbindung.** Nicht spezifiziert. Entscheidung mit Story 02.
6. **Verhalten bei Verbindungsabbruch in der Einrichtung.** Nicht spezifiziert. Der Entwurf geht verloren, weil er nur im Client liegt.

## 8. Hinweise zur Architektur

- **Kein Konflikt der Story mit den Architekturregeln.** Die Standardwerte und die Validierung liegen im Backend, der Game-Client rendert nur.
- **Typen im Game-Paket.** Das Game-Paket hat eigene Typen der API, weil es nichts aus `backend` importieren darf. Abweichungen zwischen beiden Seiten werden durch Tests (I-Ebene und K-Ebene mit identischen Beispielen) abgefangen, nicht durch einen gemeinsamen Typ.
- **Bestehende Unstimmigkeit, nicht von Story 01 berührt.** Das Root-Dokument nennt in Meilenstein 2 und im Testabschnitt ein Paket `shared` (Simulation, zerstörbare Blöcke). Die Paketliste und das Prinzip „Spielregeln ausschließlich im Backend“ kennen es nicht. Die Klärung ist vor Meilenstein 2 nötig.
