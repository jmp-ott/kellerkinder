# Erster Auftrag: der Match-Prototyp

Gebaut wird nur das Match. Kein Kader-Management, kein Transfermarkt, keine Finanzen außerhalb des Matches. Der Prototyp soll eine einzige Frage beantworten: Macht es Spaß, einem Match zuzuschauen und einzugreifen?

## Bevor du anfängst

Kläre diese Punkte mit jmp-ott und warte auf seine Antworten:

1. jmp-ott hat ein GitHub-Konto. Richte mit ihm zuerst die Verbindung ein (GitHub CLI, `gh auth login` mit Anmeldung im Browser) und lege das öffentliche Repository `kellerkinder` an. Das Spiel geht über GitHub Pages online. Erkläre ihm jeden Schritt kurz, bevor du ihn ausführst.
2. Vier Angriffstaktiken sind festgelegt (Rush, Default, Split, Fake). Reichen in der Verteidigung zwei (Standard und Stack) für den Prototyp?
3. Dein Plan in ein paar Zeilen: Aufbau des Projekts und Reihenfolge der Schritte.

## Umfang

**Mini-Saison:** Zehn Matches gegen drei KI-Teams. Jedes Team kommt mehrmals dran, damit es Rückspiele gibt. Dazu eine kleine Tabelle.

**Teams:**

- **Nordwind** (dein Clan): mrtz (Ingame-Leader), kalle (AWP), f1nn (Entry), jojo (Support), brkn (Lurker). Werte nach dem Entwurf `2-Kader`.
- **Kraken Collective:** stellt sich gern auf einen Platz und passt sich schnell an.
- **Rotfuchs:** spielt aggressiv und schnell.
- **Ostwall:** spielt langsam und abwartend.

Die Teams sollen sich spürbar anders spielen.

**Map:** Hafen. Aufbau wie im Entwurf `4-Match`: A oben links (Kran), B unten rechts (Lagerhallen), Mitte, T-Start unten links, CT-Start oben rechts.

**Match:**

- Bis 13 gewonnene Runden, höchstens 24, Seitenwechsel nach 12
- Vereinfachte Wirtschaft mit drei Kaufregeln wie im Entwurf `3-Taktik`
- Taktik vor dem Match wählen, Regler für Tempo, Ziel, Aggressivität, Granaten
- Taktiken haben einen Wert „einstudiert“, der mit Nutzung steigt

**Simulation:**

- Eine Runde besteht aus Bewegungen und Duellen. Ausgang abhängig von Spielerwerten, Rollen, Taktik gegen Aufstellung des Gegners, „einstudiert“ und Zufall.
- Spielerqualität bleibt am wichtigsten. Die Taktik verschiebt die Chancen nur.
- Ein deutlich besseres Team soll ungefähr zwei von drei Matches gewinnen. Prüfe das mit Tests über viele Seeds.
- **Gegner mit Gedächtnis:** KI-Teams zählen, welche Taktiken du gegen sie spielst, und stellen sich im Rückspiel darauf ein.

**Viewer:**

- PixiJS, Hochformat, Spieler als Punkte mit Anfangsbuchstaben, Laufwege, Schüsse, Bombe
- Geschwindigkeit x1, x2, x5, Pause und „Nur Ergebnis zeigen“
- Automatisch langsamer bei wichtigen Runden: 1-gegen-mehrere, Matchball, letzte Runde
- Scoreboard mit Geld und Rundenverlauf, Lebensbalken, Ereignisse mit Rundennummer, neueste oben
- Ein Match dauert bei x2 etwa zwei bis drei Minuten

**Timeout:**

- Zwei pro Match
- Die Lage in einem Satz und zwei bis drei konkrete Vorschläge, die aus der Situation entstehen (zum Beispiel vom Ingame-Leader, vom AWP-Spieler und „beim Plan bleiben“)
- Jeder Vorschlag mit Vor- und Nachteilen; die Wahl wirkt sich auf die nächsten Runden aus

**Debrief:**

- Ergebnis und die zwei Runden, in denen das Match gekippt ist (die größten Ausschläge der Siegchance)
- Ein bis zwei Sätze aus echten Match-Daten, etwa „brkn ist viermal allein auf A gestorben“ oder „Ihr habt fünf von sechs Force-Buys verloren“
- Knopf „Training darauf ausrichten“: verbessert vor dem nächsten Match gezielt einen Wert oder eine Taktik
- Beim Rückspiel ein Satz des gegnerischen Coaches, falls sich das Team auf dich eingestellt hat

## Fertig, wenn

- Das Spiel über GitHub Pages auf dem iPhone von jmp-ott läuft und sich auf den Home-Bildschirm legen lässt
- Alle zehn Matches spielbar sind und der Spielstand nach dem Schließen erhalten bleibt
- Die Tests zur Balance grün sind
- Der Look den Entwürfen folgt

## Danach

jmp-ott spielt die zehn Matches und beantwortet zwei Fragen:

1. Will ich nach einer Niederlage sofort das Rückspiel?
2. Kann ich erklären, warum ich verloren habe?

Erst wenn beide Antworten „ja“ sind, geht es mit Version 1 weiter (siehe `docs/KONZEPT.md`, Stufenplan).
