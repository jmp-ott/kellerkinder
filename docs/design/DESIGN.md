# Design-Vorgaben

Grundlage sind die Entwürfe in `bilder/` und `html/`. Die HTML-Dateien sind die genauere Vorlage: Farben, Abstände und Größen lassen sich dort direkt ablesen.

## Bildschirme

| Datei | Inhalt |
| --- | --- |
| 1-Start | Startbildschirm im HLTV-Stil: nächstes Match, Rang, Punkte, Kasse mit Reichweite, Postfach mit Entscheidungen, Szene-Ticker |
| 2-Kader | Kaderliste mit Sternen und Form, Spielerprofil mit Charakterzug, Werten als Spannen und Ligaschnitt |
| 3-Taktik | Map und Seite, vier Grundtaktiken mit „einstudiert“, Regler in Stufen, Kaufregeln, Ausrechenbarkeit, Hinweis vom Analysten |
| 4-Match | Scoreboard mit Geld und Rundenverlauf, Map von oben mit Spielern als Punkte mit Anfangsbuchstaben, Steuerung, Spieler mit Lebensbalken, Ereignisse |
| 5-Timeout | Lage und drei Vorschläge mit Vor- und Nachteilen |
| 6-Debrief | Ergebnis, die zwei Runden, in denen das Match gekippt ist, zwei Erkenntnisse, Rivalen-Zitat, „Training darauf ausrichten“ |

## Farben

| Zweck | Wert |
| --- | --- |
| Hintergrund | #0A0A0B |
| Fläche (Karten) | #141416 |
| Fläche, zweite Ebene | #1F1F23 |
| Rahmen | #2A2A2E |
| Rahmen, kräftig | #3A3A40 |
| Text | #F2F2F2 |
| Text, zweitrangig | #C9C9CF |
| Text, leise | #9A9AA2 |
| Eigenes Team und Akzent | #FF6B1A |
| Gegner | #4DA3FF |
| Gewinn, gut | #3DDC84 |
| Warnung, knapp | #FFB020 |
| Verlust, schlecht | #FF5C5C |
| Sterne | #FFC53D |

Eine Akzentfarbe, sparsam eingesetzt. Keine Farbverläufe, keine Emojis.

## Schrift

- **Barlow** (400, 500, 600, 700) für Fließtext und Bedienelemente, 13–15 px
- **Barlow Condensed** (700, 800) für Überschriften, Zahlen und Ergebnisse, 20–44 px
- **Beschriftungen** wie „NÄCHSTES MATCH“: 10,5–11 px, fett, Großbuchstaben, Abstand 0,14 em, leise Textfarbe

## Formen und Maße

- Basisbreite 390 px, Ränder 16 px, Abstände zwischen Abschnitten 20–24 px
- Karten: Ecken 12–14 px, Rahmen 1 px; ausgewählt: Rahmen 2 px in Orange
- Knöpfe: mindestens 44 px hoch, Ecken 8–10 px; Hauptknopf orange mit dunkler Schrift, Nebenknopf nur mit Rahmen
- Pillen und Umschalter: Ecken rund (999 px); ausgewählte Stufe hell (#F2F2F2) mit dunkler Schrift
- Navigation unten: Start, Kader, Taktik, Liga, Club; aktiver Punkt orange
- Ein einziger Hauptschritt pro Bildschirm. Auf dem Start ist das „Weiter“.
