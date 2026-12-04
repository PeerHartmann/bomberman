# Spezifikation 04: Mit dem Handy beitreten

- Story: `docs/stories/04-controller-beitritt.md` (Kopf: Pakete `backend`, `controller`)
- Phase: Spezifikation (Architekt)
- Betroffene Dokumentation: `ARCHITECTURE.md`, `packages/backend/ARCHITECTURE.md`, `packages/controller/ARCHITECTURE.md`

## 1. Ziel und Abgrenzung

Ein Handy öffnet über den QR-Code die Controller-Seite, gibt einen Namen ein und tritt bei. Es sieht danach seine Bestätigung und seine Farbe, kann Richtung und Bombe senden und tritt nach Sperren oder App-Wechsel automatisch wieder seinem Slot bei. Falsche oder abgelaufene Raumcodes führen zu einer verständlichen Meldung.

Nicht Teil dieser Spezifikation:
- Spielstart, Mindestzahl, „Spiel läuft bereits“ (Story 03). Es gibt in dieser Story keine Spielphase.
- Simulation: Das Backend nimmt Eingaben an und puffert sie. Bewegung, Bomben und Tick folgen mit Meilenstein 2.
- Änderungen am Game-Paket. Die Lobby (Story 02) zeigt Beitritt und Trennung bereits. `lobby.updated` bleibt unverändert und enthält kein Token.
- Das Beenden von Räumen nach Timeout (Root, Wert offen). „Abgelaufen“ heißt hier: Der Raum ist nicht mehr im Speicher, das Backend antwortet `room.unknown`.
- Änderungen an `container/` (siehe Abschnitt 7, Konflikt 1).

## 2. Entscheidungen dieser Spezifikation

| Thema | Entscheidung | Begründung |
|---|---|---|
| Wiederbeitritt | `room.join` erhält das optionale Feld `token`. Mit Token ist die Nachricht ein Wiederbeitritt, ohne Token ein neuer Beitritt. | Die Backend-Doku (Story 02) kündigt genau das an: „Ein erneutes `room.join` ohne Token ist ein neuer Beitritt“. Keine neue Nachrichtenart nötig. |
| Token | Das Backend erzeugt beim ersten Beitritt ein Token (128 Bit, kryptografisch zufällig, 32 Hex-Zeichen) und sendet es in `room.joined`. Es gehört zu einem Slot in einem Raum. Es wird nie an den Display gesendet. | Das Token ist das einzige Wiedererkennungsmerkmal. Es darf nicht erratbar sein und nicht in `lobby.updated` stehen. |
| Ungültiges Token | Antwort `session.invalid`. Das Backend legt nie still einen neuen Slot an. | Sonst würde ein Handy mit abgelaufener Sitzung unbemerkt einen weiteren Slot belegen. Der Controller entscheidet, ob er neu beitritt. |
| Reservierung (offene Frage der Story) | Ein getrennter Slot bleibt reserviert, solange der Raum existiert. Es gibt keinen Timeout. | Konsistent mit Spec 02 (Slots werden nie freigegeben) und der Lobby-Phase: Der Spieler soll nie seinen Platz verlieren, weil das Handy gesperrt war. Das Risiko (ein verlorenes Handy blockiert den Slot) ist in Abschnitt 7 benannt. Der Mensch bestätigt oder nennt einen Wert. |
| Doppelte Verbindung | Tritt dasselbe Token mit einer zweiten Verbindung bei, ersetzt sie die erste. Die alte Verbindung erhält `error session.replaced`, verliert ihre Rolle, und ihr späteres Schließen ändert den Slot nicht. | Nach dem Sperren hält das Backend die alte Verbindung oft noch für offen (halb offene Verbindung). Ohne Ersetzen wäre der Wiederbeitritt abgelehnt, und ein spätes `close` der alten Verbindung würde den Spieler fälschlich als getrennt markieren. |
| Kein Ping-Pong | Der Controller tritt nach `session.replaced` nicht automatisch wieder bei, sondern bietet „Hier fortsetzen“ an. | Zwei offene Tabs würden sich sonst endlos gegenseitig verdrängen. |
| Eingaben | Zwei Nachrichten: `input.dir` (Richtung oder `null`) und `input.bomb`. Keine Antwort bei Erfolg. | Root: Intents `{dir}` und `{bomb}`, nur bei Änderung senden. |
| Eingabepuffer | Pro Slot: letzte Richtung und Anzahl wartender Bomben, höchstens `MAX_PENDING_BOMBS = 3`. Das Backend puffert unabhängig von einer Spielphase. Der Tick verbraucht den Puffer erst ab Meilenstein 2. | Es gibt noch keine Phase (Story 03). Der Puffer ist die Schnittstelle zum späteren Tick. Der Wert 3 ist eine Annahme (Abschnitt 7). |
| Trennung und Eingaben | Bei Trennung wird die Richtung des Slots auf `null` gesetzt, wartende Bomben bleiben. | Eine gehaltene Richtung darf nicht weiterlaufen, wenn das Handy weg ist. |
| Controller bei Spielstart | Der Controller zeigt Richtung und Bombenknopf nach dem Beitritt immer an. Es gibt keine Nachricht „Spiel gestartet“. | Der Controller erhält laut Root keinen Spielzustand, und Story 03 ist nicht spezifiziert. Offene Frage 2. |
| Meldungen | Die Texte für Fehlercodes stehen in der `ui/`-Schicht des Controllers. Das Backend sendet nur Codes. | Das Backend kennt keine Darstellung. |
| Reconnect | Bei Verbindungsverlust: Wiederholung nach 1 s, 2 s, 4 s, danach alle 5 s. Beim Sichtbarwerden der Seite (`visibilitychange` auf `visible`) wird sofort eine neue Verbindung aufgebaut, auch wenn die alte offen scheint. | Handy-Browser melden das Ende einer Verbindung nach dem Sperren oft spät oder nie. |
| Sitzungsspeicher | `localStorage`, Schlüssel `bomberman.session`, Wert `{ "roomCode": string, "token": string }`. Eine gespeicherte Sitzung gilt nur für denselben Raumcode wie im URL-Hash. | Root: Token in `localStorage`. Ein anderer Raumcode bedeutet ein anderes Spiel. |
| Auslieferung | Das Backend liefert den gebauten Controller unter `/controller/` aus Verzeichnis `CONTROLLER_DIST_DIR`. Der Controller wird mit `base: "/controller/"` gebaut. | Root: „Ein Deployment“. Ohne Auslieferung öffnet der QR-Code eine 404-Seite (AK1). |
| Raumcode im Hash | Der Hash enthält genau vier Ziffern, z. B. `#4711`. Die Beispiele `#ABCD` aus der Doku sind ein Fehler und wurden korrigiert. | Raumcodes sind vierstellig numerisch (Spec 01, 02). |

## 3. Betroffene Bereiche

**backend**
- `room.join`: optionales Feld `token`, Wiederbeitritt.
- `room.joined`: neues Feld `token`.
- Neue Nachrichten `input.dir`, `input.bomb`. Neue Fehlercodes `session.invalid`, `session.replaced`, `input.not-joined`.
- Raum: Sitzungstabelle (Token zu Slot) und Eingabepuffer je Slot. Laufzeitbezug: aktuelle Controller-Verbindung je Slot.
- Trennung: Nur die aktuelle Verbindung eines Slots markiert ihn als getrennt und setzt die Richtung zurück.
- Statische Auslieferung von `/controller/` aus `CONTROLLER_DIST_DIR` (Abschnitt 4.5).

**controller** (bisher nur `package.json` und `ARCHITECTURE.md`)
- `api/`: WebSocket-Verbindung, Senden, Empfangen, Prüfung eingehender Nachrichten, Reconnect-Zeitplan.
- `logic/`: Raumcode aus dem Hash, Sitzungsspeicher, Beitritts- und Verbindungszustand, Eingabezustand (Richtung, Bombe).
- `ui/`: Namensformular, Statusanzeige mit Farbe, Fehlermeldungen, Richtungstasten, Bombenknopf.
- Vite-Konfiguration mit `base: "/controller/"`, Vitest.

**game**: nicht betroffen. **workflow**: nicht betroffen.

## 4. Schnittstellen

### 4.1 Nachrichten (zusätzlich zu Story 01 und 02)

**Controller → Backend**

| Typ | Payload | Bedeutung |
|---|---|---|
| `room.join` | `{ roomCode: string, name?: string, token?: string }` | Ohne `token`: neuer Beitritt, `name` ist Pflicht. Mit `token`: Wiederbeitritt, `name` wird ignoriert. |
| `input.dir` | `{ dir: "up" \| "down" \| "left" \| "right" \| null }` | Aktuelle Richtung. `null` heißt stehen bleiben. |
| `input.bomb` | – | Eine Bombe legen. |

**Backend → Controller**

| Typ | Payload | Bedeutung |
|---|---|---|
| `room.joined` | `{ slot, name, color, token: string }` | Beitritt oder Wiederbeitritt bestätigt. Beim Wiederbeitritt kommen derselbe Slot, Name, dieselbe Farbe und dasselbe Token zurück. |
| `error` | `{ code: "session.invalid" }` | Token unbekannt, leer oder gehört zu einem anderen Raum. |
| `error` | `{ code: "session.replaced" }` | Unaufgefordert an die alte Verbindung, wenn eine neue Verbindung dasselbe Token nutzt. Die alte Verbindung hat danach keine Rolle mehr. |
| `error` | `{ code: "input.not-joined" }` | `input.*` von einer Verbindung, die kein Controller ist (keine Rolle, Display oder ersetzt). |

Alle Codes aus Story 02 gelten weiter. Auf `input.dir` und `input.bomb` gibt es bei Erfolg keine Antwort. Der Display erhält durch Eingaben in dieser Story keine Nachricht.

### 4.2 Reihenfolge der Prüfungen

`room.join`, die erste fehlschlagende Prüfung antwortet, der Zustand bleibt unverändert:

1. Form: `roomCode` ist String. `token` ist, wenn vorhanden, ein String. `name` ist, wenn vorhanden, ein String und ohne `token` Pflicht (`message.invalid`).
2. Verbindung hat keine Rolle (`connection.role-taken`).
3. Raum existiert (`room.unknown`).
4. Mit `token`: Token gehört zu einem Slot dieses Raums (`session.invalid`), dann Wiederbeitritt.
   Ohne `token`: Name gültig (`name.invalid`), dann freier Slot (`room.full`), dann neuer Beitritt.

`input.dir` und `input.bomb`: Form (`message.invalid`, bei `input.dir` ist `dir` eines der vier Wörter oder `null`), dann Rolle Controller (`input.not-joined`).

### 4.3 Ablauf Wiederbeitritt

1. Controller sendet `room.join` mit `roomCode` und `token` über eine neue Verbindung.
2. Backend verbindet den Slot mit dieser Verbindung. War eine andere Verbindung für den Slot eingetragen und noch offen, erhält sie `session.replaced` und verliert ihre Rolle.
3. Backend setzt `connected: true`, antwortet mit `room.joined` und sendet `lobby.updated` an den Display. Die Richtung des Slots ist `null`.

### 4.4 Trennung

Schließt eine Verbindung, markiert das Backend den Slot nur dann als getrennt (`connected: false`, Richtung `null`, `lobby.updated`), wenn diese Verbindung die aktuelle des Slots ist. Eine ersetzte Verbindung ändert nichts.

### 4.5 HTTP: Controller-Auslieferung

| Methode | Pfad | Antwort |
|---|---|---|
| `GET`, `HEAD` | `/controller/` | `index.html` des Controllers. Nur wenn `CONTROLLER_DIST_DIR` gesetzt ist. |
| `GET`, `HEAD` | `/controller/<datei>` | Datei aus diesem Verzeichnis, Content-Type nach Endung, wie bei der Spieloberfläche. |
| andere Methoden | `/controller/…` | `405`. |
| beliebig | `/controller/…` ohne `CONTROLLER_DIST_DIR`, außerhalb des Verzeichnisses (auch `..`, `%2e%2e`, `%2f`) oder unbekannte Datei | `404`. Dateien der Spieloberfläche werden unter `/controller/` nie geliefert und umgekehrt. |

`CONTROLLER_DIST_DIR` ohne `index.html` bricht den Start mit Fehlermeldung ab (wie `GAME_DIST_DIR`). `/` und `/health` bleiben unverändert.

## 5. Datenmodell

**Backend (Laufzeit, nur Speicher)**

- `Direction = "up" | "down" | "left" | "right"`.
- `PlayerInput = { dir: Direction | null, pendingBombs: number }`, `0 <= pendingBombs <= MAX_PENDING_BOMBS`. Je Slot im Raum, beim Beitritt `{ null, 0 }`.
- `Room` erhält `sessions` (Token zu Slot) und `inputs` (Slot zu `PlayerInput`). Beides ist nicht Teil der API und nicht Teil von `Player` oder `lobby.updated`.
- Ein Token ist im Raum eindeutig und bleibt gültig, solange der Raum existiert. `Player` ändert sich nicht.
- `MAX_PENDING_BOMBS = 3`. Weitere Bomben werden verworfen.

**Controller (Ansichtszustand)**

- Verbindungszustand: `no-room` (Hash ungültig), `needs-name`, `joining`, `joined`, `reconnecting`, `replaced`, `error`.
- `Session = { roomCode, token }` im `localStorage`.
- Beigetreten: `{ slot, name, color: { id, name, hex } }`, eigene Typen, kein Import aus `backend`.
- Eingabezustand: Menge der gedrückten Richtungen in Reihenfolge des Drückens, aktuelle Richtung ist die zuletzt gedrückte, noch gehaltene.

## 6. Verhalten des Controllers (für Nutzer)

- **Start.** Die Seite liest den Raumcode aus dem Hash. Der Nutzer tippt nichts außer dem Namen. Ist der Hash leer oder nicht vierstellig numerisch, erscheint „Raumcode fehlt oder ist ungültig. Scanne den QR-Code am Bildschirm erneut.“ Es wird keine Verbindung aufgebaut.
- **Namensformular.** Ein Feld (höchstens 20 Zeichen) und der Knopf „Beitreten“. Der Knopf ist bei leerem Namen oder nur Leerzeichen gesperrt. Während des Beitritts sind weitere Klicks wirkungslos.
- **Beigetreten.** Die Seite zeigt „Du bist dabei“, den Namen, den Farbnamen und eine Farbfläche mit dem `hex` der Antwort. Darunter stehen vier Richtungstasten (Hoch, Runter, Links, Rechts) und ein Bombenknopf „Bombe“.
- **Eingaben.** Drücken einer Richtung sendet sie einmal, Loslassen sendet `null`. Drücken mehrerer Richtungen: Es gilt die zuletzt gedrückte, die noch gehalten wird. Der Bombenknopf sendet pro Druck eine Bombe, nicht beim Halten. Ohne offene Verbindung wird nichts gesendet.
- **Verbindung weg.** Der Status „Verbindung getrennt, verbinde neu …“ erscheint. Der Controller tritt mit dem gespeicherten Token wieder bei (Reconnect-Zeitplan siehe Abschnitt 2). Gehaltene Richtungen gelten dabei als losgelassen.
- **Seite kommt zurück.** Bei `visibilitychange` auf `visible` baut der Controller sofort eine neue Verbindung auf und tritt mit dem Token bei. Meldungen der abgelösten Verbindung werden ignoriert.
- **Seite neu geladen.** Gibt es eine gespeicherte Sitzung für denselben Raumcode, tritt der Controller ohne Namensformular mit dem Token bei. Eine Sitzung für einen anderen Raumcode wird ignoriert und erst bei einem erfolgreichen neuen Beitritt ersetzt.
- **Fehlermeldungen** (immer mit `role="alert"`, ohne technische Codes):

| Anlass | Text |
|---|---|
| `room.unknown` | „Raum nicht gefunden. Der Code ist falsch oder der Raum ist abgelaufen. Scanne den QR-Code am Bildschirm erneut.“ |
| `room.full` | „Raum ist voll. Es sind schon 4 Spieler dabei.“ |
| `name.invalid` | „Bitte gib einen Namen mit 1 bis 20 Zeichen ein.“ |
| `session.invalid` | „Deine Sitzung ist abgelaufen. Bitte tritt neu bei.“ |
| `session.replaced` | „Du bist auf einem anderen Tab oder Gerät beigetreten.“ mit Knopf „Hier fortsetzen“ |
| keine Verbindung beim ersten Beitritt | „Keine Verbindung zum Spiel. Bitte versuche es erneut.“ |
| `message.invalid`, `connection.role-taken`, unbekannter Code | „Beitritt nicht möglich. Bitte lade die Seite neu.“ |

  Nach `room.unknown` und `room.full` gibt es kein Namensformular und keine Wiederholung. Nach `name.invalid` und fehlender Verbindung bleibt das Formular mit dem eingegebenen Namen sichtbar. Nach `session.invalid` und `room.unknown` beim Wiederbeitritt wird die Sitzung gelöscht, bei `session.invalid` erscheint das Namensformular.
- **Wake Lock** wird nach dem Beitritt angefordert und beim Sichtbarwerden erneut. Fehlt die API, passiert nichts.

## 7. Konflikte, Annahmen und offene Fragen

**Konflikte und Lücken**

1. **Container liefert den Controller nicht aus.** AK1 verlangt, dass der QR-Code die Controller-Seite öffnet. Dafür muss das Image den Controller bauen, kopieren und `CONTROLLER_DIST_DIR` setzen. `container/` ist kein Paket und ist laut `workflow.json` für keine Rolle schreibbar. Spec 05 und deren Tests erwarten dort 404 für `/controller/`. Entscheidung durch den Menschen: `container/` und die Container-Tests in dieser Story anpassen (Schreibrechte ergänzen oder manuell), oder AK1 nur gegen das Backend mit Verzeichnis prüfen. Diese Spezifikation plant die Backend-Auslieferung und die Tests I1.x. Die Root-Doku nennt den Controller im Container noch als „nicht enthalten“.
2. **Kein Startsignal für den Controller.** AK4 sagt „sobald das Spiel läuft“. Es gibt weder Phase noch Nachricht dafür. Der Controller zeigt die Bedienelemente nach dem Beitritt immer, das Backend puffert in jeder Phase. Entscheidung für Story 03: Nachricht `game.started` an Controller, oder Verwerfen von Eingaben vor dem Start im Backend.
3. **Story-Kopf ohne `game`.** AK3 („Der Bildschirm zeigt mich in der Lobby“) betrifft das Game-Paket. Das ist durch Story 02 abgedeckt. Dieser Lauf prüft es nur indirekt über `lobby.updated` (I3.2).

**Annahmen**

1. Slot-Reservierung ohne Timeout (Abschnitt 2).
2. `MAX_PENDING_BOMBS = 3`.
3. Reconnect-Zeitplan 1 s, 2 s, 4 s, dann 5 s ohne Obergrenze der Versuche.
4. Token-Länge 32 Hex-Zeichen.
5. Ein Spieler kann seinen Namen beim Wiederbeitritt nicht ändern.
6. Der Controller-Build liegt als statische Dateien vor. Wie er in den Container kommt, regelt Konflikt 1.

**Offene Fragen**

1. **Wie lange bleibt ein Slot reserviert?** (Frage der Story.) Vorschlag: bis der Raum endet. Alternative: nach z. B. 60 Sekunden Trennung freigeben, dann liefert das alte Token `session.invalid`. Das erfordert eine Uhr im Backend und eine Entscheidung für den Raum-Timeout (Root, Wert offen).
2. Startsignal und Verhalten von Eingaben vor dem Spielstart (Konflikt 2).
3. Vibration und Spielevents am Controller sind weiter nicht vorgesehen.
4. D-Pad oder Joystick: Diese Spezifikation plant ein D-Pad aus vier Tasten, die Entscheidung am Gerät bleibt offen.

## 8. Testplan je Akzeptanzkriterium

**Testebenen**

- **U** Unit, Backend: reine Funktionen (Token, Eingabepuffer), Vitest.
- **I** Integration, Backend: echter Server auf freiem Port mit WebSocket-Clients, Vitest. Prüfung des Speicherzustands über den injizierten `RoomStore` (`rooms.get(code)`).
- **L** Logik und API, Controller: ohne DOM, WebSocket und `localStorage` als Fakes, Fake-Timer, Vitest.
- **K** Komponente, Controller: `ui/` mit jsdom, Logik als Fake oder mit Fake-WebSocket.
- **A** Architektur: statische Prüfung über Tests.

**Testfixtures**

- Backend: Raumcode `4711` über injizierten Generator, Testkatalog aus Spec 01, Namen `Ada`, `Ben`, `Cem`, `Dora`, `Eli`. Ein Fixture-Verzeichnis mit `index.html` und `assets/app.js` für `CONTROLLER_DIST_DIR`, daneben ein zweites für `GAME_DIST_DIR` mit anderem Inhalt.
- Controller: Raumcode `4711`, Token `T-ada` (Fake-Wert, die Länge prüft nur das Backend), Antwort `room.joined` mit `{slot: 0, name: "Ada", color: {id: "red", name: "Rot", hex: "#E53935"}, token: "T-ada"}`. Fake-WebSocket zeichnet gesendete Nachrichten auf und lässt Nachrichten, Öffnen und Schließen auslösen.

### AK1: Der QR-Code öffnet die Controller-Seite mit dem Raumcode, ohne Eintippen

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| L1.1 | L | `parseRoomCode` mit `"#4711"`, `"#0042"`, `""`, `"#12"`, `"#ABCD"`, `"#47111"`, `"#4711x"`. | `"4711"`, `"0042"`, dann je `null`. |
| K1.1 | K | Seite mit Hash `#4711`. | Raumcode `4711` ist sichtbar. Es gibt kein Eingabefeld für den Raumcode, nur das Feld für den Namen. |
| K1.2 | K | Hash leer oder `#ABCD`. | Der Text „Raumcode fehlt oder ist ungültig. Scanne den QR-Code am Bildschirm erneut.“ in einem Element mit `role="alert"`. Kein Namensformular, es wurde keine WebSocket-Verbindung geöffnet. |
| I1.1 | I | Server mit `CONTROLLER_DIST_DIR`. `GET /controller/` und `GET /controller/assets/app.js`. | `200`. `text/html` bzw. JavaScript-Content-Type. Inhalt entspricht der Fixture. |
| I1.2 | I | Server mit beiden Verzeichnissen. `GET /` und `GET /health`. | Weiter die Spieloberfläche bzw. `{"service":"bomberman","status":"ok"}`. Der Controller liegt nicht unter `/`. |
| I1.3 | I | `GET /controller/../index.html`, `/controller/%2e%2e/index.html`, `/controller/%2f`, `/controller/fehlt.js`. | Immer `404`. Der Inhalt der Spieloberfläche wird nie geliefert. |
| I1.4 | I | `POST /controller/`. | `405`. |
| I1.5 | I | Server ohne `CONTROLLER_DIST_DIR`. `GET /controller/`. | `404`. |
| I1.6 | I | Start mit `CONTROLLER_DIST_DIR` auf ein Verzeichnis ohne `index.html`. | Start bricht mit Fehlermeldung ab, die die Variable nennt (Prozess-Exit ungleich 0). |
| U1.1 | U | Konfiguration lesen mit gesetztem und ungesetztem `CONTROLLER_DIST_DIR`. | Gesetzt: Pfad. Ungesetzt: kein Controller-Verzeichnis. |
| A1 | A | `packages/controller/vite.config.ts`. | Enthält `base: "/controller/"`. |

### AK2: Name eingeben, „Beitreten“ antippen

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| K2.1 | K | Seite mit Hash `#4711`, Feld leer, dann `"   "`. | Knopf „Beitreten“ vorhanden und gesperrt. Das Feld hat `maxlength` 20. Es wird nichts gesendet. |
| L2.1 | L | Eingabe `"  Ada "`, Klick auf „Beitreten“ (Fake-Socket öffnet). | Genau eine Nachricht: `{type: "room.join", roomCode: "4711", name: "Ada"}`. Kein Feld `token`. Der Zustand ist `joining`. |
| L2.2 | L | Zweiter Klick im Zustand `joining`. | Keine weitere Nachricht. |
| K2.2 | K | Antwort `error name.invalid`. | Text „Bitte gib einen Namen mit 1 bis 20 Zeichen ein.“ sichtbar. Das Formular ist sichtbar und enthält den Namen noch. |
| L2.3 | L | Verbindung öffnet nicht (Fehler beim Aufbau) beim ersten Beitritt. | Text „Keine Verbindung zum Spiel. Bitte versuche es erneut.“ Formular mit Namen bleibt, ein erneuter Klick sendet erneut. Keine automatische Wiederholung. |
| I2.1 | I | `room.join` ohne `token` mit `"  Ada "`. | Wie Spec 02 (I3.1): `room.joined` mit `Ada`, Slot 0, Rot. Zusätzlich `token`. |
| I2.2 | I | `room.join` mit `name: 5`, mit `token: 5`, ohne `name` und ohne `token`. | Je `error message.invalid`, Zustand unverändert. |

### AK3: Nach dem Beitritt sehe ich meine Bestätigung und meine Farbe, der Bildschirm zeigt mich

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| L3.1 | L | `room.joined` (Fixture) im Zustand `joining`. | Zustand `joined` mit Slot 0, Name `Ada`, Farbe Rot. Der Speicher enthält `bomberman.session` = `{roomCode: "4711", token: "T-ada"}`. |
| K3.1 | K | Zustand `joined` (Fixture). | „Du bist dabei“, `Ada`, `Rot` sichtbar. Die Farbfläche trägt `#E53935`. Das Namensformular ist weg. |
| L3.2 | L | Eingehende Nachrichten: `room.joined` mit fehlendem `token`, `slot: 7`, `color` ohne `hex`. Außerdem `lobby.updated` und kaputtes JSON. | Alle werden ignoriert (gültiger Zustand bleibt, kein Absturz). `parseServerMessage` liefert `null`. |
| I3.1 | I | Zwei Beitritte `Ada`, `Ben`. | Beide `room.joined` enthalten `token` als 32 Hex-Zeichen, die beiden Tokens sind verschieden. |
| I3.2 | I | Beitritt, Trennung, Wiederbeitritt mit Display. | Jede `lobby.updated` und `room.created` enthält an keiner Stelle ein Token (rekursive Suche nach dem Tokenwert und nach dem Schlüssel `token`). Spieler erscheinen mit Name und Farbe wie in Spec 02. |
| U3.1 | U | Token erzeugen, 1000 Mal. | Alle verschieden, alle 32 Hex-Zeichen. |

### AK4: Richtung und Bombenknopf nutzen

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| L4.1 | L | Zustand `joined`, Verbindung offen. Richtung `up` drücken, loslassen. | Nachrichten in Reihenfolge: `{type: "input.dir", dir: "up"}`, `{type: "input.dir", dir: null}`. |
| L4.2 | L | `up` zweimal drücken, ohne loszulassen. | Genau eine Nachricht. |
| L4.3 | L | `up` drücken, `left` drücken, `left` loslassen, `up` loslassen. | `up`, `left`, `up`, `null`. |
| L4.4 | L | Bombe drücken, halten, loslassen, erneut drücken. | Genau zwei Nachrichten `{type: "input.bomb"}`, keine beim Loslassen. |
| L4.5 | L | Drücken vor dem Beitritt und bei geschlossener Verbindung. | Keine Nachricht. |
| L4.6 | L | `up` halten, Verbindung bricht ab und kommt wieder (Wiederbeitritt). | Während der Trennung keine Nachricht. Danach ist die aktuelle Richtung `null`, es wird keine Richtung nachgesendet. Ein erneutes Drücken von `up` sendet `up`. |
| K4.1 | K | Zustand `joined` und Zustand `needs-name`. | `joined`: Tasten mit Beschriftung „Hoch“, „Runter“, „Links“, „Rechts“ und „Bombe“ sichtbar. `needs-name`: nicht vorhanden. |
| K4.2 | K | `pointerdown`, `pointerup`, `pointercancel` und `pointerleave` auf einer Richtungstaste. | `pointerdown` ruft Drücken, jedes der drei anderen Ereignisse ruft Loslassen, nie doppelt. |
| I4.1 | I | Controller `Ada`. `input.dir` mit `left`, dann `null`. | Puffer von Slot 0: erst `dir: "left"`, dann `null`. Es kommt keine Nachricht zurück (150 ms warten). |
| I4.2 | I | Fünfmal `input.bomb`. | `pendingBombs` ist nach jedem Aufruf bis 3 gewachsen, bleibt dann bei 3. |
| I4.3 | I | `input.dir` mit `"diagonal"`, mit `1`, ohne `dir`. | Je `error message.invalid`. Puffer unverändert. |
| I4.4 | I | `input.dir` und `input.bomb` von einer Verbindung ohne Rolle und vom Display. | Je `error input.not-joined`. Kein Puffer verändert. |
| I4.5 | I | `Ada` sendet `up`, `Ben` sendet `down` und eine Bombe. | Slot 0: `up`, 0 Bomben. Slot 1: `down`, 1 Bombe. |
| I4.6 | I | `Ada` hält `up` mit einer wartenden Bombe, Verbindung schließt. | Slot 0: `dir: null`, `pendingBombs` bleibt 1. Spieler `connected: false`. |
| I4.7 | I | Eingaben von `Ada`. | Der Display erhält keine Nachricht durch die Eingaben. |
| U4.1 | U | Reine Funktion für den Puffer: Richtung setzen, Bombe hinzufügen (mit Obergrenze), Richtung zurücksetzen. | Wie in I4.1, I4.2, I4.6, ohne Server. |

### AK5: Nach Sperren oder App-Wechsel trete ich automatisch wieder meinem Slot bei

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| I5.1 | I | `Ada` tritt bei (Token `T`), Verbindung schließt. Neue Verbindung sendet `room.join {roomCode: "4711", token: T}`. | Display: erst `lobby.updated` mit Slot 0 `connected: false`, dann mit `connected: true`. Antwort `room.joined`: Slot 0, `Ada`, Rot, Token `T`. Die Spielerliste hat einen Eintrag. |
| I5.2 | I | Vier Spieler, Slot 2 trennt. Wiederbeitritt von Slot 2 mit Token. Danach fünftes Handy mit Namen. | Wiederbeitritt erfolgreich, obwohl der Raum voll ist. Das fünfte Handy bekommt `room.full`. Es gibt weiter vier Spieler. |
| I5.3 | I | Wiederbeitritt mit `token` und `name: "Zed"`. | Name im Antwort und in der Lobby bleibt `Ada`. |
| I5.4 | I | Wiederbeitritt mit unbekanntem Token, mit `""`, mit Token aus einem anderen Raum. | Je `error session.invalid`. Es entsteht kein Slot, kein `lobby.updated`, Zustand unverändert. |
| I5.5 | I | Wiederbeitritt mit Token und Code `9999`. | `error room.unknown` (Raum wird vor dem Token geprüft). |
| I5.6 | I | Wiederbeitritt mit Token, während die erste Verbindung noch offen ist. | Erste Verbindung erhält `error session.replaced`, zweite `room.joined`. Schließt die erste danach, bleibt `connected: true` und der Display erhält kein weiteres `lobby.updated`. `input.dir` der ersten Verbindung ergibt `input.not-joined`. |
| I5.7 | I | Verbindung mit Rolle sendet `room.join` mit Token. | `error connection.role-taken`. |
| I5.8 | I | Trennung, danach 2 Sekunden (echte Zeit) warten, danach Wiederbeitritt. | Erfolg. Der Slot ist nicht freigegeben worden (keine Zeitgrenze). Das Warten ist kurz, die Prüfung zeigt nur, dass kein Timeout existiert. |
| I5.9 | I | Trennung von Slot 0, danach ein neues Handy mit Namen. | Neues Handy bekommt Slot 1 (Spec 02, I5.3 bleibt gültig). |
| L5.1 | L | Sitzungsspeicher mit Fake-Storage: speichern, laden, löschen. Inhalt kein JSON, Inhalt ohne `token`, Storage wirft beim Zugriff. | Normale Fälle liefern die Sitzung bzw. `null`. Ungültiger Inhalt und Fehler liefern `null` und werfen nicht. Beitritt funktioniert dann ohne Speicher. |
| L5.2 | L | Seite mit Hash `#4711` und gespeicherter Sitzung `{4711, T-ada}`. | Kein Namensformular. Die erste Nachricht ist `{type: "room.join", roomCode: "4711", token: "T-ada"}` ohne `name`. Nach `room.joined` Zustand `joined`. |
| L5.3 | L | Gespeicherte Sitzung für `9999`, Hash `#4711`. | Namensformular, es wird nichts gesendet. Die alte Sitzung bleibt, bis ein Beitritt gelingt, dann steht dort `{4711, neues Token}`. |
| L5.4 | L | Im Zustand `joined` schließt die Verbindung. Fake-Timer um 1000, 2000, 4000, 5000, 5000 ms vorrücken, jedes Mal schlägt der Aufbau fehl. | Zustand `reconnecting`. Neue Aufbauversuche genau nach diesen Abständen. Der sechste Versuch folgt nach 5000 ms. |
| L5.5 | L | Wie L5.4, der zweite Versuch gelingt und `room.joined` kommt. | Zustand `joined` mit gleichem Slot und gleicher Farbe. Der Zeitplan beginnt bei einem späteren Abbruch wieder bei 1000 ms. Jede Wiederholung sendet `room.join` mit `token`. |
| L5.6 | L | Zustand `joined`, Verbindung offen. `visibilitychange` auf `visible`. | Die alte Verbindung wird geschlossen, eine neue geöffnet, `room.join` mit Token gesendet. Eine Nachricht der alten Verbindung (z. B. `session.replaced`) wird ignoriert. Bei `hidden` passiert nichts. |
| L5.7 | L | `visibilitychange` auf `visible`, während ein Wiederholungs-Timer läuft. | Der Timer wird abgebrochen, sofort ein Versuch gestartet. Es läuft nie mehr als ein Versuch. |
| L5.8 | L | Beim Wiederbeitritt `error session.invalid`. | Sitzung aus dem Speicher gelöscht, Zustand `needs-name`, Text „Deine Sitzung ist abgelaufen. Bitte tritt neu bei.“ Keine weitere automatische Wiederholung. |
| L5.9 | L | Beim Wiederbeitritt `error room.unknown`. | Sitzung gelöscht, Fehlertext von `room.unknown`, keine Wiederholung. |
| L5.10 | L | `error session.replaced` im Zustand `joined`. | Zustand `replaced`, keine automatische Wiederholung. „Hier fortsetzen“ sendet `room.join` mit Token. Die Sitzung bleibt gespeichert. |
| L5.11 | L | Wake Lock: API vorhanden, nicht vorhanden, Anforderung wird abgelehnt. | Nach `joined` und nach `visible` wird angefordert (nur wenn vorhanden). Fehlende API oder Ablehnung ändert den Zustand nicht und wirft nicht. |
| K5.1 | K | Zustand `reconnecting`, danach `joined`. | „Verbindung getrennt, verbinde neu …“ sichtbar, die Richtungstasten sind gesperrt. Danach ist der Text weg, „Du bist dabei“ und die Farbe sind wieder da. |

### AK6: Falscher oder abgelaufener Raumcode führt zu verständlicher Meldung

| ID | Ebene | Eingabe | Erwartet |
|---|---|---|---|
| I6.1 | I | `room.join` mit `9999`, mit `"abcd"`, mit `"47"`. | Je `error room.unknown`. Kein `lobby.updated`. |
| I6.2 | I | Zweite Server-Instanz mit demselben Raumcode-Generator, ohne `room.create`. Beitritt mit `4711`. | `error room.unknown`. So wird „abgelaufen“ (Raum nicht im Speicher) nachgebildet. |
| L6.1 | L | Erster Beitritt, Antwort `error room.unknown`. | Zustand `error`. Text „Raum nicht gefunden. Der Code ist falsch oder der Raum ist abgelaufen. Scanne den QR-Code am Bildschirm erneut.“ Kein Namensformular, keine Wiederholung. |
| L6.2 | L | Antwort `error room.full`. | Text beginnt mit „Raum ist voll“. Kein Formular, keine Wiederholung. Schließt Spec 02, C6.1. |
| L6.3 | L | Tabelle: `room.unknown`, `room.full`, `name.invalid`, `session.invalid`, `session.replaced`, `message.invalid`, `connection.role-taken`, `input.not-joined`, ein unbekannter Code `x.y`. | Jeder Text ist nicht leer, deutsch und enthält weder den Code noch das Wort „error“. Unbekannte und technische Codes ergeben „Beitritt nicht möglich. Bitte lade die Seite neu.“ |
| K6.1 | K | Fehlerzustand für `room.unknown` und `room.full`. | Der Text steht in einem Element mit `role="alert"`. |

### Architekturprüfungen

| ID | Ebene | Prüfung | Erwartet |
|---|---|---|---|
| A2 | A (Controller) | Importe in `packages/controller/src`. | Kein Import aus `backend`, `game`, `workflow`, keine Pfade aus anderen Paketen. |
| A3 | A (Controller) | Schichten. | `api/` importiert weder `logic/` noch `ui/`. `logic/` importiert nicht `ui/`. `ui/` verwendet weder `WebSocket` noch `fetch`. Die Namen `WebSocket` und `localStorage` kommen nur in `api/` bzw. dem Sitzungsmodul von `logic/` vor. |
| A4 | A (Controller) | Quelltext. | Keine Farbwerte (`#`-Hexliteral für Spielerfarben), keine Farbliste, kein `MAX_PLAYERS` und keine Prüfung auf 4 Spieler. Farben kommen nur aus `color.hex` der Antwort. Das Namenslimit 20 darf nur als `maxlength` der Eingabe vorkommen. |
| A5 | A (Controller) | Gesendete Nachrichtentypen im Quelltext. | Nur `room.join`, `input.dir`, `input.bomb`. |
| A6 | A (Backend) | `packages/backend/package.json` und Importe in `src/`. | Keine Abhängigkeit auf ein Workspace-Paket, keine neue Laufzeitabhängigkeit, kein Import aus `controller`. |
| A7 | A (Backend) | Quelltext der Auslieferung. | Kennt weder Räume noch Spielregeln (wie Spec 05). |

## 9. Hinweise zur Architektur

- Spielregeln (Slots, Kapazität, Namensprüfung, Token, Obergrenze der Bomben) liegen im Backend. Der Controller begrenzt Eingaben nur zur Bedienung, die Prüfung bleibt beim Backend.
- Der Controller bildet die API in eigenen Typen ab (`api/`). Abweichungen zwischen Backend und Controller fängt der gleiche Satz Beispielnachrichten in I2.1 und L3.1 ab. Eine automatische Vertragsprüfung bleibt offen (Root, offene Punkte).
- Das Token ist ein Geheimnis zwischen Backend und Handy. Es steht nie in einer Nachricht an den Display und nie in Logs.
