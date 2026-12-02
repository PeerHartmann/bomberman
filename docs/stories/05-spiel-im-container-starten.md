---
pakete: [backend, game]
---

# 05 Spiel im Container starten

Status: Freigegeben

## Story

Als Entwickler oder Betreiber des Spiels möchte ich das Spiel mit dokumentierten Befehlen als Container-Image bereitstellen und lokal starten, damit es ohne manuelle Einrichtung lauffähig ist und Backend und Spieloberfläche zusammen laufen.

## Akzeptanzkriterien

1. Es gibt einen dokumentierten Build-Befehl. Nach erfolgreichem Lauf sind die Container-Images, die Backend und Spieloberfläche enthalten, im lokalen Container-System vorhanden. Das prüft man mit dem Auflistungsbefehl von Docker oder Podman.
2. Der Build-Befehl endet bei Erfolg mit dem Exit-Code 0. Bei einem Fehler endet er mit einem Exit-Code ungleich 0 und einer Fehlermeldung, die den Schritt nennt, der fehlgeschlagen ist.
3. Es gibt einen dokumentierten Startbefehl, der das Spiel lokal startet. Auf einem Rechner, auf dem außer Docker oder Podman keine Spiel-Software installiert ist, startet er das Spiel, ohne dass vorher der Build-Befehl ausgeführt werden muss. Weitere Programme oder Abhängigkeiten müssen nicht von Hand installiert werden.
4. Bei Erfolg endet der Startbefehl mit einer Meldung, die die Adresse der Spieloberfläche nennt, und mit dem Exit-Code 0. Bei einem Fehler endet er mit einem Exit-Code ungleich 0 und einer Fehlermeldung.
5. Nach dem Start ist die Spieloberfläche im Browser unter der fest vorgegebenen Adresse erreichbar, die in der Dokumentation steht. Die Startseite wird ohne Fehlermeldung angezeigt.
6. Nach dem Start laufen Backend und Spieloberfläche gleichzeitig. Beide sind unter ihren fest vorgegebenen Adressen erreichbar, und die Spieloberfläche zeigt ohne Fehlermeldung an, dass sie das Backend erreicht.
7. Ein dokumentierter Stopbefehl beendet Backend und Spieloberfläche. Danach sind alle in Kriterium 5 und 6 genannten Adressen im Browser nicht mehr erreichbar.
8. Nach einem Stopp startet das Spiel mit demselben Startbefehl erneut und erreicht wieder den Zustand aus Kriterium 6. Der Spielzustand wird beim Stopp verworfen: Eine vor dem Stopp angelegte Partie oder Spielerdaten sind nach dem Neustart nicht mehr vorhanden. Dafür müssen keine Dateien und keine Container von Hand gelöscht werden.
9. Die Dokumentation nennt Build-Befehl, Startbefehl, Stopbefehl, alle Adressen und die Voraussetzungen, einschließlich der unterstützten Versionen von Docker und Podman.
10. Ist weder Docker noch Podman gestartet, bricht der Build-Befehl und der Startbefehl mit einer verständlichen Meldung ab, die den Grund nennt (z. B. „Docker ist nicht gestartet“), statt mit einer technischen Fehlerkette.

## Nicht im Umfang

- Veröffentlichung des Container-Images in einer Ablage (Registry). Das folgt später mit dem Hosting.

## Offene Fragen

Keine. Die Rolle ist auf „Entwickler oder Betreiber“ gesetzt, die Veröffentlichung des Images ist ausgeklammert. Die Entscheidungen stehen im Protokoll unter `.tmp/workflow/05-entwurf.md`.

## Workflow

- [x] entwurf: freigegeben
- [x] spezifikation: freigegeben
- [x] test: freigegeben
- [ ] implementierung: wartet auf Freigabe
