---
pakete: [backend, game]
---

# Userstory 02: Lobby mit QR-Code

**Als** Person am Bildschirm,
**möchte ich** nach der Einrichtung einen QR-Code und den Raumcode sehen,
**damit** die Mitspieler mit ihren Handys schnell beitreten können.

## Akzeptanzkriterien

- Nach „Weiter“ aus der Einrichtung erscheint die Lobby mit einem großen QR-Code und dem vierstelligen Raumcode.
- Der QR-Code führt auf die Controller-Seite mit dem Raumcode im Hash (siehe `packages/controller/ARCHITECTURE.md`).
- Die Lobby zeigt jeden beigetretenen Spieler mit Name und zugewiesener Farbe.
- Die Einstellungen aus der Einrichtung sind in der Lobby sichtbar, damit alle sehen, was gespielt wird.
- Ein Spieler, der beitritt oder die Verbindung verliert, wird in der Lobby sofort aktualisiert.
- Maximal 4 Spieler können beitreten. Ein fünftes Handy bekommt die Meldung „Raum ist voll“.

## Offene Fragen

- Soll der Raum auch nach dem Schließen der Lobby wieder beitretbar sein?

## Workflow

- [x] entwurf: freigegeben
- [x] spezifikation: freigegeben
- [x] test: freigegeben
- [x] implementierung: freigegeben
