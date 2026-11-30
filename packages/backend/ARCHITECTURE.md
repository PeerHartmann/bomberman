# Architektur-Regeln: Backend-Paket

Das Backend ist der Server (Node, `ws`). Es hält den gesamten Spielzustand im Speicher, führt die Simulation aus und ist die einzige Quelle für Spielregeln. Das allgemeine Zielbild steht in der Root-`ARCHITECTURE.md`.

## 1. Abhängigkeiten und Grenzen

- Das Backend hängt von keinem anderen Paket ab. Es importiert nichts aus `game`, `controller` oder `workflow`.
- Spielregeln leben ausschließlich hier. Clients rendern nur, was das Backend sendet, und senden Intents oder Einstellungen zur Prüfung.
- Das Backend definiert die API. Die Clients bilden sie in eigenen Typen ab.

## 2. API (WebSocket, JSON)

Endpunkt: `/ws` (Annahme). Alle Nachrichten sind JSON mit einem Feld `type`.

Verwaltungsnachrichten gehen in beide Richtungen. Spielzustand und Spielevents gehen nur an den Display, nie an Controller.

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
- `Room`: enthält `settings: RoomSettings`. Die Räume liegen in `Map<roomCode, Room>`.

## 4. Validierung

- Die Prüfung der Einstellungen ist eine reine Funktion. Eingabe ist die Anfrage und der Katalog, Ausgabe ist gültig oder eine Liste von Gründen.
- Abgelehnte Anfragen verändern keinen Zustand. Ein Raum entsteht nur bei vollständig gültigen Einstellungen.
- Die Prüfung läuft im Backend, nicht im Client. Der Client darf Eingaben vorab begrenzen, das ersetzt die Prüfung nicht.

## 5. Verhalten

- Der Raum entsteht erst mit `room.create`. Das Öffnen des Displays und der Katalogabruf legen keinen Raum an.
- Die Einstellungen bleiben unverändert im Raum, bis der Raum endet.
- Der Raum ist an die Verbindung des Displays gebunden, der Display ist der Host. Das Beenden nach Timeout folgt der Root-`ARCHITECTURE.md`.

## 6. Tests

- Unit (Vitest): Validierung und Katalogprüfung mit injiziertem Testkatalog.
- Integration (Vitest): echter Server auf freiem Port mit WebSocket-Client. Prüft Nachrichten und den Speicherzustand.
- Die Testfixtures sind Testwerte und keine Produktwerte. Die Items in Schritt 1 sind offen.

## Offene Punkte

- Item-Katalog Schritt 1 und Grenzen der Itemanzahl (Produktwerte). Siehe `docs/specs/01-spiel-einrichten.md`, Abschnitt 7.
- Verhalten bei einem zweiten `room.create` auf derselben Verbindung. Entscheidung mit Story 02.
- Keine automatische Prüfung, dass die Typen des Game-Pakets zur API passen. Das bleibt bis zu einer Entscheidung über Vertragstests offen.
