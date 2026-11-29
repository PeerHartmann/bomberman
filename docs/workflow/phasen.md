# Vorgehensmodell: Phasen

## Ziel

Die Entwicklung eines Features läuft in festen Phasen ab. Jede Phase hat eine klar beschriebene Aufgabe, eine Rolle, Eingaben, Ergebnisse und Abnahmekriterien. Jede Phase endet mit einer Pause, in der ein Mensch das Ergebnis prüft und freigibt. Der Ablauf folgt diesem Modell und wird nicht spontan abgeändert.

## Grundprinzipien

- **Feste Reihenfolge.** Die Phasen laufen in der beschriebenen Reihenfolge. Der Ablauf ist nicht frei wählbar.
- **Ein Ergebnis pro Phase.** Jede Phase liefert ein benanntes Artefakt, das in der Pause geprüft werden kann.
- **Mensch entscheidet über Weitergehen.** Kein Übergang in die nächste Phase ohne explizite Freigabe.
- **Nachvollziehbarkeit.** Jede Phase hinterlässt einen eigenen Commit. Alle Commits eines Features liegen auf einem eigenen Branch `story/NN-slug`.

## Phasen

| # | Phase | Rolle | Eingabe | Ergebnis | Abnahme |
|---|---|---|---|---|---|
| 1 | **Story** | Analyst | Idee, bestehende Userstories, Architektur | Userstory im bestehenden Format (Als/möchte ich/damit, Akzeptanzkriterien, offene Fragen) | Keine offenen Fragen mehr, Idee passt zur Architektur |
| 2 | **Spezifikation** | Architekt | Userstory | Beschreibung der betroffenen Bereiche, Schnittstellen, Datenmodell und Testplan je Akzeptanzkriterium | Jedes Akzeptanzkriterium ist durch mindestens einen geplanten Test abgedeckt, Architekturregeln sind eingehalten |
| 3 | **Test** | Testentwickler | Spezifikation | Tests, die zu diesem Zeitpunkt fehlschlagen | Tests sind vorhanden und schlagen aus fachlichen Gründen fehl, nicht wegen Syntaxfehlern |
| 4 | **Implementierung** | Entwickler | Spezifikation, Tests | Umsetzung der Spezifikation | Alle Tests sind grün, Typprüfung und Linting sind ohne Fehler |
| 5 | **Review** | Reviewer | Umsetzung, Userstory, Spezifikation, Architekturregeln | Befund: freigegeben oder Liste von Auffälligkeiten | Freigegeben, sonst Rücksprung zu Phase 4 |
| 6 | **Dokumentation** | Redakteur | Umsetzung, Userstory | Aktualisierte Dokumentation des Projekts | Dokumentation spiegelt den neuen Stand wider |

## Pausen und Freigabe

- Nach jeder Phase hält der Ablauf an.
- In der Pause prüft ein Mensch das Ergebnis, zum Beispiel über die Änderungen im Versionsverlauf.
- Manuelle Anpassungen sind ausdrücklich erlaubt.
- Nach manuellen Anpassungen werden die Abnahmekriterien der Phase erneut geprüft.
- Weiter geht es erst nach expliziter Freigabe.

## Phase 1 im Detail

- Zweck: Die Idee in eine prüfbare Userstory übersetzen und die Idee selbst hinterfragen. Geprüft werden Machbarkeit, Widerspruch zur Architektur, Überschneidung mit bestehenden Stories und Umfang.
- Die Phase kann mit Rückfragen zurückkommen. Die Rückfragen werden einem Menschen gestellt und dessen Antworten fließen in die nächste Runde ein.
- Mögliche Ergebnisse: `bereit`, `Klärung nötig`, `abgelehnt` (mit Begründung, danach endet der Ablauf).
- Ablage: Userstories liegen zentral in `docs/stories/NN-slug.md`, die Nummerierung ist global und fortlaufend. Jede Story nennt im Kopf die betroffenen Pakete, z. B. `pakete: [backend, game, controller]`. So lassen sich Stories pro Modul filtern, ohne sie zu verschieben. Übergreifende Stories bleiben dadurch zusammen.

## Rücksprünge

- Nur definierte Rücksprünge sind zulässig: von Review zurück zur Implementierung, und von Test oder Implementierung zurück zur Spezifikation, wenn die Tests an der falschen Stelle stehen.
- Die Zahl der Schleifen ist begrenzt. Danach endet der Ablauf mit dem Status „nicht abgeschlossen“ und einem Bericht.

## Offene Punkte

- Soll nach der Story-Phase ebenfalls pausiert werden? Bisher angenommen: ja.
- Eine End-to-End-Phase für Browser- und Handy-Verifikation kommt später.

## Folgeschritte

1. **Vorgehensmodell** (dieses Dokument): abgestimmt, bevor der nächste Schritt beginnt.
2. **Umsetzung als Code:** Das Modell wird später als Code formuliert. Der Code ist Dokumentation im Sinne von Docs-as-Code: Die Phasen, Rollen und Abnahmen liegen als versionierte Beschreibung im Projekt und erzeugen den Ablauf, statt ihn nur zu beschreiben.
3. **Rollen:** Die Beschreibung der einzelnen Rollen folgt, nachdem das Modell steht.
