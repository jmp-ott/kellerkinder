# Stand des Projekts

Diese Datei hält fest, was gebaut ist, was entschieden wurde und was später kommt. Sie wird nach jedem größeren Schritt aktualisiert, damit nichts verloren geht.

## Match-Prototyp (erster Auftrag)

| Schritt | Stand |
| --- | --- |
| 1. Gerüst, GitHub, Pages, PWA | fertig |
| 2. Simulation und Balance-Tests | fertig |
| 3. Match-Viewer (PixiJS) | fertig |
| 4. Taktik-Bildschirm | fertig |
| 5. Timeout | fertig |
| 6. Debrief | fertig |
| 7. Mini-Saison | fertig |
| 8. Polish | in Arbeit |

Danach spielt jmp-ott die Saison und beantwortet die zwei Fragen aus `ERSTER-AUFTRAG.md`. Erst bei zweimal „ja“ geht es mit Version 1 weiter.

## Entscheidungen von jmp-ott

**Match und Taktik**
- Verteidigung: zwei Taktiken (Standard, Stack) reichen für den Prototyp.
- Vor dem Match je eine Angriffs- und Verteidigungstaktik; Änderung zur Halbzeit möglich; die Startseite wird ausgelost.
- 12:12 ist ein Unentschieden.
- „Einstudiert“ wächst mit jeder gespielten Runde (etwa 1 Punkt pro 2 Runden), nichts verfällt.

**Timeout**
- Zwei pro Match. Vorschläge aus dem Team mit Vor- und Nachteilen.
- Wem du folgst, der spielt etwas besser, wer übergangen wird, etwas schlechter.
- KI-Teams nehmen nach vier verlorenen Runden in Folge selbst ein Timeout.

**Training und Entwicklung**
- Bewusst mild: Spieler sollen nicht zu stark werden. Spielpraxis trägt zur Entwicklung bei.
- Spielpraxis: +0,1 pro Match auf die zwei Rollenwerte. Training: +0,5 auf einen Wert oder +5 % einstudiert. Höchstens +2 pro Wert.

**Saison**
- Gegner: Ostwall schwächer, Kraken etwa gleich stark, Rotfuchs klar stärker.
- Spielplan: 4x Kraken, 3x Rotfuchs, 3x Ostwall. Die KI-Teams spielen auch gegeneinander.
- Punkte in der Liga: Sieg 2, Unentschieden 1, Niederlage 0.
- Gegner merken sich deine Angriffe; Matches gegen andere Teams zählen halb.

## Für später (Version 1 und danach)

Diese Wünsche sind notiert und kommen nach dem Prototyp:

- **Startseite als Portal:** Postfach mit Entscheidungen (Verträge, Einladungen, Ereignisse), Szene-Ticker, Kasse (Entwurf `1-Start`).
- **Clan-Zentrale:** Spielzimmer, gemieteter Raum, Sponsor, Trainer.
- **Kader und Training** als eigene Bereiche (Entwurf `2-Kader`): Werte, Entwicklung, Trainingsplan.
- **Globale Punkteliste über alle Teams,** nach dem Vorbild der früheren ESL-Punkte. Im Spiel mit erfundenem Namen.
- Weitere Maps mit Map-Veto, Online-Cups, Liga mit Aufstieg, Transfermarkt (siehe `KONZEPT.md`, Stufenplan).
