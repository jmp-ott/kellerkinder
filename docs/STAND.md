# Stand des Projekts

Diese Datei hält fest, was gebaut ist, was entschieden wurde und was später kommt. Sie wird nach jedem größeren Schritt aktualisiert, damit nichts verloren geht.

## Match-Prototyp (erster Auftrag)

| Schritt | Stand |
| --- | --- |
| 1. Gerüst, GitHub, Pages, PWA | fertig |
| 2. Simulation und Balance-Tests | fertig |
| 3. Match-Viewer (erst PixiJS, jetzt Three.js) | fertig |
| 4. Taktik-Bildschirm | fertig |
| 5. Timeout | fertig |
| 6. Debrief | fertig |
| 7. Mini-Saison | fertig |
| 8. Polish | fertig, Offline-Test auf dem iPhone steht aus |

Danach spielt jmp-ott die Saison und beantwortet die zwei Fragen aus `ERSTER-AUFTRAG.md`. Erst bei zweimal „ja“ geht es mit Version 1 weiter.

## Entscheidungen von jmp-ott

**Match und Taktik**
- Verteidigung: zwei Taktiken (Standard, Stack) reichen für den Prototyp.
- Vor dem Match je eine Angriffs- und Verteidigungstaktik; Änderung zur Halbzeit möglich; die Startseite wird ausgelost.
- 12:12 ist ein Unentschieden.
- „Einstudiert“ wächst mit jeder gespielten Runde (etwa 1 Punkt pro 2 Runden), nichts verfällt.

**Wirtschaft (gebaut)**
- Pistolrunde zu Beginn jeder Halbzeit, danach Eco, Force oder Vollkauf.
- Geld pro Kill 300, Rundensieg 3.250 (mit Bombe 3.500), gelegte Bombe +800 auch bei Niederlage.
- Verlustbonus steigt mit der Niederlagenserie von 1.400 bis 3.400.
- AWP als teurer Zusatz für den AWPer.
- Gekauft wird automatisch nach den drei Kaufregeln aus dem Taktik-Bildschirm. Im Timeout kann man Eco oder Force erzwingen.

**Match-Viewer (gebaut)**
- Geschwindigkeit x1, x2, x5, Pause und „Nur Ergebnis zeigen“.
- Automatisch langsamer bei Clutch (1 gegen mehrere), Matchball und letzter Runde.

**Timeout**
- Zwei pro Match. Vorschläge aus dem Team mit Vor- und Nachteilen.
- Wem du folgst, der spielt etwas besser, wer übergangen wird, etwas schlechter.
- Ein Timeout wirkt nur über eine bessere Taktik, nicht von selbst. Der falsche Vorschlag kostet, beim Plan bleiben ändert nichts.
- Die Anweisung aus dem Timeout gilt vier Runden. Steht ein Stack aus dem Timeout und der Gegner kommt woanders, kehrt mrtz von sich aus zum Plan zurück.
- Richtung: Du bereitest vor, mrtz liest im Spiel.
- KI-Teams nehmen nach vier verlorenen Runden in Folge selbst ein Timeout.

**Training und Entwicklung**
- Bewusst mild: Spieler sollen nicht zu stark werden. Spielpraxis trägt zur Entwicklung bei.
- Spielpraxis: +0,1 pro Match auf die zwei Rollenwerte. Training: +0,5 auf einen Wert oder +5 % einstudiert. Höchstens +2 pro Wert.

**Saison**
- Gegner: Ostwall schwächer, Kraken etwa gleich stark, Rotfuchs klar stärker.
- Spielplan: 4x Kraken, 3x Rotfuchs, 3x Ostwall. Die KI-Teams spielen auch gegeneinander.
- Punkte in der Liga: Sieg 2, Unentschieden 1, Niederlage 0.
- Gegner merken sich deine Angriffe (Platz und wie oft du rushst); Matches gegen andere Teams zählen halb.
- Wer oft rusht, trifft auf Verteidiger, die ihm früh entgegengehen. Das bremst den Rush, macht sie aber gegen langsame Angriffe verwundbar.

**Verteidigung**
- Stack A, Stack B und Aggressiv gibt es über Ziel und Regler im Taktik-Bildschirm.

**Rolle des Spielers im Match**
- Du bist Coach, nicht Kapitän: Der Ingame-Leader callt die Runden, du machst den Plan, nimmst Timeouts und redest in der Halbzeit.
- Offen: ob mehr Eingreifen oder mehr Zuschauen besser ist. Wird nach den Messungen und dem Test entschieden.

## Test des Prototyps

- jmp-ott spielt die Saison am Stück, eine zweite Testperson gibt es nicht.
- Ein Match dauert unter 60 Sekunden.
- Protokoll: nach jedem Match Spannung, Kontrolle und Verstehen von 1 bis 5. Notieren, wo man eingreifen wollte. x5 und „Nur Ergebnis“ zählen.
- Vorher misst Claude, wie stark Entscheidungen wirken (Teil 1 aus dem Briefing „Machen die Runden Spaß?“).
- Wirkungsband (korrigiert nach Rechnung von Muse): Ein ganzer Plan soll 10–15 Prozentpunkte Matchpunkte bringen, das sind nur 3–4 Punkte Vorteil pro Runde über das ganze Match. Ein einzelner Read darf 8–15 Punkte pro Runde bringen, wenn er nach drei, vier Runden abklingt.
- Frühere Einzelwerte (Prozentpunkte pro Runde, gegen einen sturen Gegner, also Obergrenze): Timeout-Swap 49 → 74 %, Stack gegen Stur-A 63 → 76 %.
- Ein Match dauert auf x2 (Starttempo) etwa 3 Minuten, auf x5 gut 1 Minute. Ein enges Match gegen Kraken auf x2 etwa 3:40.

## Ergebnis der Messung (Details in `MESSUNG.md`)

- Richtig gelesene Angriffe wirken im Labor stark (8–19 Punkte pro Runde), ein Überraschungswechsel bringt gegen Kraken 15–25 Punkte für zwei, drei Runden.
- Im echten Match lohnt Nachdenken heute nicht: Ein Planer, der wie ein Mensch reagiert, gewinnt 41 %, stur „Rush offen“ 56 %, das Orakel 65 %.
- Die Verteidigung hat keine lohnende Entscheidung, das Timeout wirkt nicht, Kaufentscheidungen sind fast egal, das Saison-Gedächtnis ist kaum zu spüren, Spieler-Passung gibt es nicht.
- Diagnose bestätigt: Entscheidungen wirken klein und unsichtbar. Die Ursache liegt vor allem in der Simulation, nicht in der Oberfläche.

## Reparatur der Simulation (im Spiel seit 13.12.2026)

Gebaut: KI-Teams mit lesbaren Gewohnheiten, Rush ohne Lesen, „Aggressiv“ kontert Rush, Stack mit Kreuzfeuer und gemeinsamem Retake, Timeout-Anweisung gilt vier Runden, ehrliche Gegnerberichte. Alle Tests grün.

Ergebnis (Details in `MESSUNG.md`, Abschnitt „Nach der Reparatur“):
- Ein richtiger Stack bringt jetzt +17 Punkte pro Runde, ein falscher kostet 15.
- Das Timeout wirkt nur über die richtige Wahl: gegen einen Stack auf euer Ziel +7 Punkte in den nächsten drei Runden, der falsche Vorschlag −8, beim Plan bleiben 0.
- Reagieren schlägt Sturheit im Match weiter nicht klar (41–43 % gegen 39–41 %), das Orakel kommt auf 75 %.
- Nordwind gewinnt insgesamt nur noch etwa 40 % statt 51 %, gegen Rotfuchs 13–22 %.

Erkenntnis: Der Ingame-Leader liest vieles schon selbst in der Runde. Coach-Entscheidungen müssen Dinge sein, die er nicht kann: Vorbereitung auf Gewohnheiten, Aufstellung und Rollen, Timeouts mit echter Wirkung.

## Taktikbuch (seit 14.12.2026)

Anlass: Im Test waren die Matches langweilig, der eigene Einfluss zu klein und vier feste Angriffe zu wenig.

Gebaut (erster Versuch, nur Angriff):
- Jeder Angriff im Buch hat für jeden Spieler einen Weg (A über Kaimauer, A über die Brücke, B über Lagerweg, B über die Mitte, seit dem neuen Hafen auch A durch die Gasse und B durchs Lagerhaus) und eine Aufgabe (Als Erster rein, Nachrücken, Lurken, Linie halten, Lärm machen). Dazu Ziel, Tempo und „Sofort rein“.
- Die vier alten Taktiken sind fertige Einträge, eigene lassen sich anlegen, ändern und löschen.
- Passung: Wer eine Aufgabe bekommt, die ihm mehr liegt als die übliche seiner Rolle, spielt besser, und umgekehrt. Ein Punkt im Editor zeigt das (grün, gelb, rot).
- Zange: Angreifer aus zwei Richtungen überfordern die Verteidiger. Die AWP ist im Laufen schwach.
- Jedes Setup hat seinen eigenen Wert für „einstudiert“. Neue Setups starten bei 30 %, jede Änderung an einem Spieler kostet 10 Punkte. Spielpraxis und Training heben den Wert.
- Bis zu drei Setups gehen mit ins Match, das erste ist der Hauptplan. mrtz wechselt nach zwei verlorenen Runden in Folge auf das nächste.
- Im Match steht unter der Karte, was gerade gespielt wird. Nach dem Match zeigt die Auswertung pro Setup die Bilanz, gewonnene Eröffnungsduelle und den besten Spieler.

Gemessen (im Labor, gegen Standard-Verteidigung): Auf B gewinnt eine Zange aus zwei Richtungen 74 % der Runden, alle durch die Mitte 58 %, mit zwei Lurkern 60 %. Ein schwacher Spieler als Erster kostet etwa 5 Punkte. Nordwind gewinnt über die Saison wieder etwa die Hälfte.

Offen: Die Verteidigung genauso (Spieler auf Plätze stellen), Timeout-Vorschlag „Ab jetzt Setup X“. Dass A deutlich schwerer war als B, ist mit dem neuen Hafen behoben.

## Fragen von mrtz (seit 14.12.2026)

Anlass: Das Vorbereiten mit dem Taktikbuch trägt, das Zuschauen war langweilig.

- **mrtz fragt** zwischen zwei Runden, höchstens viermal pro Match, mit mindestens drei Runden Abstand, nur bei echten Mustern. Es gibt drei Anlässe: Der Gegner stapelt euer Ziel, dein Setup hat zweimal in Folge verloren, oder der Gegner kommt dreimal gleich auf denselben Platz. Zwei Antworten, die Wahl gilt vier Runden und kostet kein Timeout.
- Gemessen (450 Matches): etwa 3 Fragen pro Match. Immer mrtz folgen: 51 % Matchpunkte, immer dranbleiben 47 %, ohne Fragen 48 %. Wer im Nachhinein immer die bessere Antwort wählt, kommt auf 63 %, darin steckt aber auch Glück. Es gibt also keine Antwort, die immer stimmt.

## Kader, Spielerprofile und Bestenliste (seit 14.12.2026)

Ziel: Bindung an die Spieler, damit man mitfiebert.

- Nach jedem Spieltag werden die Statistiken aller 20 Spieler der Liga gespeichert, auch aus dem Match der KI-Teams. Gespeichert werden Kills, Tode, erste Kills, Clutches, Bomben und die Kills je Aufgabe aus dem Taktikbuch. Die Daten liegen im Spielstand der Saison und sind beim Export dabei.
- **Bewertung:** 1,00 ist der Schnitt der Liga, gemessen über 60 KI-Matches. Sie setzt sich aus Kills pro Runde (50 %), Überleben (30 %) und ersten Kills (20 %) zusammen, dazu ein Zuschlag für Clutches.
- **Form:** Schnitt der letzten fünf Bewertungen. Ab 1,08 gut, bis 0,92 schwach.
- **Neuer Bereich „Kader“ in der Leiste:** Spieler mit Sternen, Form und Bewertung. Im Profil stehen Formkurve, Saisonzahlen, die beste Aufgabe und alle Werte mit Liga-Schnitt und Zuwachs.
- **In der Liga:** Bestenliste nach Bewertung, Kills pro Runde, ersten Kills und Clutches, dazu die besten Spieler pro Rolle.
- Noch offen aus dem Entwurf 2-Kader: Alter, Land, Verträge, Gehälter, Chemie, Charakterzüge und Scouting.

## Runden selbst führen (seit 22.12.2026)

Anlass: Zuschauen blieb langweilig, egal in welcher Form. Jetzt gibst du die Befehle. Highlights, Liveticker und die alte Abspiel-Karte sind dafür entfallen.

- **Vor jeder Runde die Wahl:** Runde selbst führen, Runde simulieren oder das ganze Match simulieren. Mitten in einer geführten Runde geht auch „Rest simulieren“.
- **Sicht:** Gegner siehst du nur, wenn einer deiner Spieler sie sieht: nach vorn im Kegel weit, rundum nur nah. Danach bleibt sieben Sekunden ein Fragezeichen an der letzten Stelle. Schritte in der Nähe hört man ungefähr, als blaue Ringe.
- **Befehle:** Spieler ziehen oder antippen und dann das Ziel antippen. Beim Ziehen siehst du vorab, was er von dort sehen würde. Dazu „Auf A“, „Auf B“ und „Halten“ für alle oder die Ausgewählten. Beim Befehlen läuft Zeitlupe. Wer schlecht kommuniziert, reagiert später. Ohne Befehl gilt der Plan.
- **Granaten:** Rauch nimmt 16 Sekunden die Sicht, Blend macht 3,5 Sekunden fast wehrlos. Der Vorrat hängt vom Einkauf und vom Granaten-Regler ab.
- **Anfragen:** Deine Leute fragen nach Rauch, Blend und Rotation. Ohne Antwort verfällt eine Granate, beim Rotieren entscheidet das Team selbst.
- **Unter Druck:** Fällt nebenan ein Mitspieler, trifft man zwei Sekunden schlechter. Gilt nur in geführten Runden, für beide Teams.
- **Gemessen** (je 60 Matches gegen alle drei Gegner, Anteil gewonnener Runden): auf dem neuen Hafen: simuliert 48 %, geführt ohne einen Befehl 51 %, nur Anfragen bestätigen 58 %, einfacher kluger Test-Coach 57 %, planlos 34 %.
- **Technik:** `openRound()` in `src/sim/round.ts` rechnet die Runde Schritt für Schritt, `src/sim/command.ts` enthält Befehle, Sicht und Granaten. Simulierte Runden sind bitgenau gleich geblieben. Gezeichnet wird in `src/viewer/lage/`.
- **Noch offen:** Die Gegner nutzen Rauch und Blend nicht sichtbar, sondern wie bisher nur über ihre Werte. Es gibt nur die Map Hafen.

## Neuer Hafen und Taktikvorschau (seit 22.12.2026)

Anlass: Die Karte war zu simpel und die Vorschau im Taktikbuch rudimentär.

- **Karte:** drei Wege auf jeden Platz. A über Kaimauer, Containergasse oder Brücke, B über Lagerweg, Mitte oder durch das begehbare Lagerhaus mit drei Toren.
- **Deckung:** Hohes (Container, Hallenwände, Regale, Kistenstapel) nimmt die Sicht. Über Niedriges (Kisten, Betonsperren, Stapler) kann man schauen und schießen. Wer dahinter steht, ist schwerer zu treffen. Beim Ziehen wird das Ziel grün, wenn es dort Deckung gibt.
- **Taktikvorschau:** der echte Hafen mit Laufwegen, Blickfeldern, Rauch und Blend. Die „Trockenübung“ spielt den Angriff ohne Gegner ab und kommt aus derselben Simulation wie das Match (`src/sim/rehearse.ts`). Auch die Verteidigung zeigt, wer wo steht und was sieht.
- **Granaten im Plan:** Rauch und Blend lassen sich pro Setup auf die Karte setzen. In geführten Runden werfen die Leute sie selbst, solange du sie nicht führst. Simulierte Runden rechnen Granaten weiter nur über die Werte.
- **Balance-Regel von jmp-ott:** Maps müssen nicht 50/50 sein, weil zur Halbzeit die Seiten wechseln. Etwa 40 bis 60 % pro Seite sind in Ordnung. Nur ein Weg, der immer gewinnt, ist tabu.
- **Gemessen** (gleich starke Teams): Die Verteidigung gewinnt 47 % der Runden. Alle fünf über denselben Weg bringen dem Angriff 52 bis 60 %.
- **Stellschrauben geändert:** mehr Zufall im Duell, Vorteil fürs Halten etwas höher, Zange kleiner, vorgeschobene Verteidiger gegen langsame Angriffe anfälliger, Blend schwächer.
- **Offen:** Gegner werfen noch keine sichtbaren Granaten.

## 3D-Lagekarte (seit 22.12.2026)

Anlass: Die Ansicht sah noch nicht nach Commander-Bildschirm aus. jmp-ott hat die Probe auf dem iPhone bestätigt (sieht viel schöner aus, läuft flüssig). Sie ersetzt jetzt die 2D-Karte, PixiJS ist entfernt.

- **Technik:** Three.js (`src/viewer/lage/`), wird erst beim Match geladen und zeichnet nur.
- **Bild:** gesehene Flächen hell und farbig, der Rest kühl und dunkel. Um das Spielfeld steht ein ganzes Terminal als Kulisse, betretbar ist nur die Fläche im Zaun.
- **Leistung:** Schatten werden nur einmal berechnet. Ruckelt es dauerhaft, wird die Auflösung von selbst gröber.

## Großer Hafen (seit 22.12.2026)

Anlass: „nur die karte ist immer noch sehr klitzeklein“. Das Gelände hat jetzt etwa die vierfache Fläche.

- **Karte:** Kaimauer, Containergasse und Mitte als drei lange Bahnen mit Querwegen, dazu Lagerhaus mit vier Toren, Hafenverwaltung und Gleise mit Güterzug im Osten. Weiter sechs Wege, drei auf jeden Platz.
- **Laufwege:** Alle laufen, sehen, hören und werfen weiter als vorher. Verteidiger rennen beim Rotieren, solange kein Gegner in der Nähe ist. Liegt noch ein Verteidiger versteckt am Platz, holen ihn zwei Angreifer heraus, bevor gelegt wird.
- **Täuschung:** Sie wirkt stärker. Wer darauf hereinfällt, zögert beim nächsten Alarm länger.
- **Kamera:** folgt dem eigenen Team und hält beim Befehlen still. „Folgen“ ist ein Schalter, die Wahl wird gemerkt. Wer bei eingeschaltetem Folgen selbst schiebt oder zoomt, übernimmt die Kamera bis zur nächsten Runde. „Überblick“ zeigt alles. jmp-ott hat auf dem iPhone bestätigt: läuft flüssig, Laufwege passen, Folgen hilft. Ein Befehl, der bis an den Rand gezogen wird, schiebt die Karte nach. Ein Tipp auf einen Namen holt den Spieler ins Bild. Pfeile am Rand zeigen Kämpfe, Anfragen und die Bombe außerhalb des Bildes.
- **Gemessen** (gleich starke Teams): Die Verteidigung gewinnt 46 % der Runden. Alle fünf über denselben Weg bringen dem Angriff 46 bis 57 %.
- **Gegner:** Ostwall stapelt etwas seltener, stellt sich langsamer um und zielt minimal schlechter, damit es der schlagbare Gegner bleibt.
- **Offen:** Drohne, Scan und sichtbare Granaten der Gegner. Die Werte der Test-Coaches weiter oben stammen noch vom kleineren Hafen.

## Balance über ganze Saisons (Test in `season.test.ts`)

Auf dem ersten neuen Hafen (16 Saisons, Siege): immer Rush auf B 31 %, Rush mit offenem Ziel 37 %, Default mit offenem Ziel 49 %. Die folgende Tabelle stammt noch von der alten Karte.

Gemessen über 60 simulierte Saisons nach der Reparatur:

| Spielweise | Siege |
| --- | --- |
| Immer Rush auf B | 35 % |
| Rush, Ziel offen | 41 % |
| Default, Ziel offen | 39 % |
| Vorbereitet nach Gegnerbericht | 42 % |
| Reagierend wie ein Mensch | 41 % |
| Zufällig gemischt | 38 % |

Bewusst so übernommen: Nordwind ist damit schwächer als vorher (51 %). jmp-ott prüft im Test, ob die Saison zu schwer ist.

## Für später (Version 1 und danach)

Diese Wünsche sind notiert und kommen nach dem Prototyp:

- **Startseite als Portal:** Postfach mit Entscheidungen (Verträge, Einladungen, Ereignisse), Szene-Ticker, Kasse (Entwurf `1-Start`).
- **Clan-Zentrale:** Spielzimmer, gemieteter Raum, Sponsor, Trainer.
- **Kader und Training** als eigene Bereiche (Entwurf `2-Kader`): Werte, Entwicklung, Trainingsplan.
- **Globale Punkteliste über alle Teams,** nach dem Vorbild der früheren ESL-Punkte. Im Spiel mit erfundenem Namen.
- **Spielerprofile mit Statistiken:** Kills, Tode, Trades, Eröffnungsduelle, Clutches, gewonnene Matches, Entwicklung über die Zeit.
- **Taktik-Vorlagen wie Formationen im Fußballmanager:** wenige Bausteine, aus denen benannte Vorlagen entstehen, die zu den Stärken der eigenen Spieler passen müssen (etwa „über die AWP“, „Entry-Druck“, „Lurk-Spiel“). Keine 20 handgebauten Taktiken.
- **Teamchemie:** Wer oft zusammen spielt und dessen Ideen angenommen werden, spielt besser zusammen. Die Stimmung aus dem Timeout ist ein erster Baustein.
- **Bedingter Plan für den Ingame-Leader** (Idee, je nach Messung). Wie treu und schnell er ihn umsetzt, hängt an Führung und Kommunikation: etwa „wenn sie zweimal B stacken, wechselt auf A“.
- Weitere Maps mit Map-Veto, Online-Cups, Liga mit Aufstieg, Transfermarkt (siehe `KONZEPT.md`, Stufenplan).
