# Messung: Wie stark wirken Entscheidungen?

Stand 13.12.2026. Teil 1 aus dem Briefing „Machen die Runden Spaß?“. Gebaut wurde dafür nichts an der Oberfläche.

Neu messen:

```bash
MESSUNG=1 npx vitest run src/sim/messung.test.ts --disableConsoleIntercept
MESSUNG2=1 npx vitest run src/sim/messung.test.ts --disableConsoleIntercept
```

## Das Wichtigste in Kürze

1. **Der Rohstoff ist da, er kommt nur nicht an.** Im Labor bringt der richtige Angriff gegen eine bekannte Verteidigung 8 bis 19 Prozentpunkte pro Runde. Ein Überraschungswechsel von B auf A bringt gegen Kraken für zwei, drei Runden 15 bis 25 Punkte und klingt nach etwa vier Runden ab. Das ist genau die gewünschte Form: groß, kurz, sichtbar.
2. **Im echten Match lohnt sich Nachdenken heute nicht.** Ein Planer, der wie ein Mensch nur auf Sichtbares reagiert, gewinnt 41 % der Matches. Stur „Default offen“ gewinnt 51 %, stur „Rush offen“ 56 %. Nur das Orakel, das den Plan des Gegners kennt, kommt auf 65 %.
3. **Die Verteidigung hat keine lohnende Entscheidung.** Gegen jeden Angriff mit offenem Ziel ist „Standard“ die beste Antwort. Ein Stack bringt +12, wenn er richtig liegt, und kostet 20 bis 40 Punkte, wenn er falsch liegt. Weil die KI einen Stack schon in der nächsten Runde meidet, verliert jeder, der in der Verteidigung variiert: Zufall 38 %, reagierend 42 %, stur Standard 49 %. Selbst das Orakel holt hier nichts heraus.
4. **Das Timeout wirkt nicht.** Nach vier verlorenen Runden gewinnt Nordwind die nächsten drei Runden mit und ohne Timeout gleich oft. Beim Vorschlag „Stack auf ihren Platz“ wird es sogar schlechter: 21 % statt 42 %. Der frühere Test war zu freundlich, weil er gegen einen sturen Gegner lief.
5. **Kaufentscheidungen sind fast egal.** Eco gegen Force nach verlorener Pistole und alle Kaufregeln liegen innerhalb von 2 Punkten. Die Wirtschaft kann automatisch bleiben.
6. **Das Gedächtnis über die Saison ist kaum zu spüren.** Rush B gegen Kraken: 46 % im ersten Match, 45 % im vierten. Die Anpassung innerhalb eines Matches ist dagegen stark (siehe 9).
7. **Spieler-Passung gibt es nicht.** +3 für einen Spieler bringt bei jeder Taktik 2 bis 3 Punkte, die Spanne zwischen den Taktiken ist höchstens 1 Punkt. Vorlagen wie „Entry-Druck“ wären heute nur Namen.
8. **Ein Match dauert auf x2, dem Starttempo, etwa drei Minuten** (eng 3:40, klar 2:30). Unter 60 Sekunden heißt: x5 oder überspringen.
9. **Spannung:** Ein Viertel der Matches ist eng (beide Teams mindestens 11). In 60 % liegt ein Team irgendwann 6 Runden hinten, nur 9 bis 15 % davon werden gedreht oder gerettet.

## Nach der Reparatur (Zweig `sim-reparatur`, Stand 13.12.2026)

Was geändert wurde:
- KI-Teams bleiben bei ihrer Aufstellung, bis sie zweimal in Folge verlieren, und haben lesbare Vorlieben.
- Ein Rush liest die Verteidigung nicht mehr, „Aggressiv“ kontert Rush.
- Ein Stack hält seinen Platz besser (Kreuzfeuer, solange drei dort stehen) und holt den anderen Platz gemeinsam zurück.
- Timeout-Anweisungen gelten vier Runden. Ein Stack aus dem Timeout wird aufgehoben, sobald der Gegner woanders kommt.
- „Gleicher Platz“ zählt erst, wenn der Gegner dreimal hintereinander dieselbe Taktik auf denselben Platz spielt.

Ergebnis:
1. **Ein Stack wirkt jetzt, wenn er richtig liegt.** Im Labor: +17 Punkte pro Runde, falsch −15. Vorher: +13 und −24.
2. **Das Timeout wirkt nur über die richtige Wahl.** Gegen einen Stack auf euer Ziel: Platz wechseln 55 statt 48 % in den nächsten drei Runden, falscher Vorschlag 40 %, beim Plan bleiben 48 %. Gegen dreimal Split auf denselben Platz: Stack 60 statt 36 % (wenige Fälle). Gegen Default-Muster bringt nichts etwas.
3. **Reagieren schlägt Sturheit weiterhin nicht klar:** reagierend 41–43 %, stur 39–41 %, vorbereitet 42 %. Das Orakel kommt auf 75 %. Der Spielraum ist da, ein einfacher Planer findet ihn nicht.
4. **Nordwind ist insgesamt schwächer geworden:** etwa 40 % Siege statt 51 %, gegen Rotfuchs nur noch 13–22 %.
5. Kaufentscheidungen bleiben egal (±2).

### 2. Spielweisen über ganze Saisons

60 Saisons pro Spielweise, gleiche Seeds für alle Spielweisen.

| Spielweise | Siege | Unentsch. | Runden | Angriff | Verteid. | Kraken | Ostwall | Rotfuchs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Default offen, Standard (stur) | 39 % | 12 % | 48 % | 48 % | 49 % | 40 % | 60 % | 17 % |
| Rush offen, Standard (stur) | 41 % | 9 % | 48 % | 47 % | 49 % | 44 % | 64 % | 14 % |
| Rush B, Standard (stur) | 35 % | 11 % | 47 % | 44 % | 49 % | 36 % | 58 % | 10 % |
| Zufällig gemischt | 38 % | 10 % | 48 % | 48 % | 48 % | 34 % | 65 % | 17 % |
| Vorbereitet (Gegnerbericht, stur) | 42 % | 11 % | 49 % | 50 % | 48 % | 42 % | 72 % | 13 % |
| Reagierend wie ein Mensch | 41 % | 11 % | 49 % | 48 % | 50 % | 37 % | 63 % | 22 % |
| Reagierend ohne Fehler | 43 % | 11 % | 49 % | 48 % | 51 % | 37 % | 68 % | 26 % |
| Orakel (Obergrenze) | 75 % | 8 % | 60 % | 63 % | 57 % | 83 % | 93 % | 47 % |

Unsicherheit bei 600 Matches: etwa ±4 Prozentpunkte bei den Siegen (95 %).

**Spannung** (aus Sicht aller Matches dieser Spielweise)

| Spielweise | eng (beide ≥ 11) | Rückstand von 6+ Runden | davon gedreht oder gerettet |
| --- | --- | --- | --- |
| Default offen, Standard (stur) | 26 % | 60 % | 13 % |
| Rush offen, Standard (stur) | 20 % | 66 % | 9 % |
| Rush B, Standard (stur) | 21 % | 64 % | 11 % |
| Zufällig gemischt | 22 % | 60 % | 7 % |
| Vorbereitet (Gegnerbericht, stur) | 25 % | 62 % | 10 % |
| Reagierend wie ein Mensch | 25 % | 57 % | 11 % |
| Reagierend ohne Fehler | 24 % | 60 % | 11 % |
| Orakel (Obergrenze) | 18 % | 68 % | 5 % |

**Gegner-Anpassung: Siegquote im Angriff gegen Kraken, 1. bis 4. Match der Saison**

| Spielweise | 1. | 2. | 3. | 4. |
| --- | --- | --- | --- | --- |
| Default offen, Standard (stur) | 45 % | 49 % | 44 % | 49 % |
| Rush offen, Standard (stur) | 50 % | 47 % | 46 % | 51 % |
| Rush B, Standard (stur) | 50 % | 43 % | 43 % | 42 % |
| Zufällig gemischt | 46 % | 48 % | 43 % | 48 % |
| Vorbereitet (Gegnerbericht, stur) | 45 % | 48 % | 46 % | 48 % |
| Reagierend wie ein Mensch | 45 % | 49 % | 46 % | 45 % |
| Reagierend ohne Fehler | 47 % | 47 % | 46 % | 47 % |
| Orakel (Obergrenze) | 68 % | 65 % | 67 % | 65 % |

_Dauer bis hier: 461 s_

### 3. Timeout

Erste Lage, in der Nordwind 4 Runden in Folge verloren hat. Gleiche Seeds, einmal ohne Timeout, einmal mit jedem Vorschlag. 150 Matches pro Gegner, Nordwind spielt „Default offen“.

| Lage | Fälle | ohne Timeout | Vorschlag 1 | Vorschlag 2 | Vorschlag 3 | Matchpunkte ohne → beste Wahl |
| --- | --- | --- | --- | --- | --- | --- |
| nach Serie: streak | 209 | 42 % · 45 % | 41 % · 45 % | 41 % · 44 % | 42 % · 45 % | 25 % → 27 % |
| nach Serie: sameSite (Default) | 20 | 40 % · 48 % | 45 % · 50 % | 37 % · 52 % | 40 % · 48 % | 18 % → 18 % |
| nach Serie: stack | 23 | 46 % · 47 % | 48 % · 49 % | 33 % · 43 % | 46 % · 47 % | 35 % → 37 % |
| nach Serie: sameSite (Fake) | 9 | 48 % · 58 % | 63 % · 68 % | 41 % · 39 % | 48 % · 58 % | 22 % → 28 % |
| nach Serie: sameSite (Split) | 14 | 36 % · 37 % | 60 % · 47 % | 45 % · 42 % | 36 % · 37 % | 14 % → 21 % |
| nach Serie: sameSite (Rush) | 30 | 39 % · 40 % | 43 % · 43 % | 42 % · 41 % | 39 % · 40 % | 13 % → 15 % |
| bei Muster: sameSite (Default) | 154 | 54 % · 55 % | 55 % · 55 % | 50 % · 55 % | 54 % · 55 % | 51 % → 52 % |
| bei Muster: stack | 68 | 48 % · 49 % | 55 % · 49 % | 40 % · 48 % | 48 % · 49 % | 46 % → 50 % |
| bei Muster: sameSite (Fake) | 39 | 44 % · 47 % | 45 % · 45 % | 40 % · 45 % | 44 % · 47 % | 26 % → 31 % |
| bei Muster: sameSite (Rush) | 81 | 38 % · 38 % | 42 % · 45 % | 42 % · 40 % | 38 % · 38 % | 20 % → 27 % |
| bei Muster: sameSite (Split) | 65 | 55 % · 48 % | 57 % · 51 % | 47 % · 48 % | 55 % · 48 % | 41 % → 41 % |

(Erste Zahl: Rundenquote der nächsten 3 Runden. Zweite Zahl: Rest der Halbzeit, nur Runden, in denen beide Teams voll gekauft haben. Matchpunkte: Sieg 1, Unentschieden 0,5.)

### 4. Kaufentscheidung

Erste Runde nach der Pistolrunde, in der Nordwind knapp bei Kasse ist. Einmal so, wie die Kaufregeln entscheiden, einmal erzwungen Eco, einmal erzwungen Force. 150 Matches pro Gegner.

| Lage | Fälle | nach Regel | Eco erzwungen | Force erzwungen | Matchpunkte Regel / Eco / Force |
| --- | --- | --- | --- | --- | --- |
| Regel wählt force | 450 | 45 % | 43 % | 45 % | 49 % / 49 % / 49 % |

**Kaufregeln über ganze Matches** (Matchpunkte gegen alle drei Gegner)

| Kaufregeln | Matchpunkte |
| --- | --- |
| Standard (alle drei an außer AWP) | 45 % |
| nie unter 2.000 sparen | 44 % |
| kein Force nach verlorener Pistole | 45 % |
| AWP nur bei Vollkauf | 45 % |

### 5. Was die Simulation an ehrlichen Ereignissen liefert

stack: 3, execute: 23, kill: 162, rotate: 18, plant: 11, defuse: 5, explode: 1, fake: 1


## Zum Wirkungsband

Die Rechnung von Muse stimmt (Tabelle 6): 54 % statt 50 % pro Runde heißen 58 % statt 42 % gewonnene Matches. Daraus folgt:

- **Ganzer Plan über ein Match:** 10 bis 15 Punkte mehr Matchpunkte entsprechen 3 bis 4 Punkten Rundenvorteil über das ganze Match.
- **Einzelner Read:** darf 8 bis 15 Punkte bringen, wenn er nach drei, vier Runden abklingt. Das tut der Wechsel aus Tabelle 9 schon.
- **Timeout:** soll als knappe Ressource in den nächsten drei Runden spürbar wirken. Heute: null.

## Vorbehalte

- Der reagierende Planer ist ein einfacher Entwurf. Ein guter Mensch kann besser sein. Das Orakel zeigt aber, dass in der Verteidigung auch mit perfektem Wissen nichts zu holen ist.
- Die Matrix nutzt gleich starke Teams mit 75 % einstudiert. Mit echtem Training ist „Fake“ stark (Fake B 60 % gegen Standard, 68 % gegen Aggressiv). Heute bremst das nur der niedrige Startwert von 20 %.
- Unsicherheit der Saisonzahlen etwa ±3 Punkte, der Timeout- und Kaufzahlen etwa ±5 Punkte.

## Alle Tabellen

## 1. Taktik gegen Taktik (Siegquote der Angreifer pro Runde)

Gleich starke Teams (alle Werte 10), alle voll gekauft, alles zu 75 % einstudiert, 3.000 Runden pro Feld.

| Angriff | Standard | Stack A | Stack B | Aggressiv | Schnitt |
| --- | --- | --- | --- | --- | --- |
| rush offen | 47 % | 67 % | 73 % | 47 % | 59 % |
| rush A | 41 % | 29 % | 81 % | 42 % | 49 % |
| rush B | 54 % | 77 % | 42 % | 52 % | 56 % |
| default offen | 45 % | 68 % | 62 % | 55 % | 57 % |
| default A | 37 % | 25 % | 64 % | 56 % | 45 % |
| default B | 55 % | 74 % | 42 % | 49 % | 55 % |
| split offen | 47 % | 64 % | 64 % | 57 % | 58 % |
| split A | 39 % | 27 % | 70 % | 59 % | 49 % |
| split B | 55 % | 74 % | 44 % | 54 % | 57 % |
| fake offen | 52 % | 63 % | 53 % | 57 % | 56 % |
| fake A | 46 % | 37 % | 56 % | 47 % | 46 % |
| fake B | 60 % | 69 % | 45 % | 68 % | 61 % |

**Angriff: Wie viel bringt der richtige Read gegen jede Verteidigung?** (Prozentpunkte pro Runde)

| Verteidigung | beste Antwort | Abstand zu „default offen“ | Abstand zur zweitbesten |
| --- | --- | --- | --- |
| Standard | fake B (60 %) | +15 | +5 |
| Stack A | rush B (77 %) | +8 | +3 |
| Stack B | rush A (81 %) | +19 | +8 |
| Aggressiv | fake B (68 %) | +14 | +9 |

**Verteidigung: Wie viel bringt der richtige Read gegen jeden Angriff?** (Prozentpunkte pro Runde, aus Sicht der Verteidiger)

| Angriff | beste Antwort | Abstand zu „Standard“ | Abstand zur zweitbesten |
| --- | --- | --- | --- |
| rush offen | Standard (53 %) | +0 | +0 |
| rush A | Stack A (71 %) | +12 | +12 |
| rush B | Stack B (58 %) | +12 | +10 |
| default offen | Standard (55 %) | +0 | +10 |
| default A | Stack A (75 %) | +11 | +11 |
| default B | Stack B (58 %) | +13 | +7 |
| split offen | Standard (53 %) | +0 | +10 |
| split A | Stack A (73 %) | +12 | +12 |
| split B | Stack B (56 %) | +12 | +10 |
| fake offen | Standard (48 %) | +0 | +1 |
| fake A | Stack A (63 %) | +9 | +9 |
| fake B | Stack B (55 %) | +15 | +15 |

_Dauer bis hier: 37 s_

## 2. Spielweisen über ganze Saisons

100 Saisons pro Spielweise, gleiche Seeds für alle Spielweisen.

| Spielweise | Siege | Unentsch. | Runden | Angriff | Verteid. | Kraken | Ostwall | Rotfuchs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Default offen, Standard (stur) | 51 % | 12 % | 52 % | 56 % | 49 % | 54 % | 64 % | 35 % |
| Rush offen, Standard (stur) | 56 % | 11 % | 54 % | 59 % | 49 % | 64 % | 75 % | 27 % |
| Rush B, Standard (stur) | 38 % | 10 % | 48 % | 47 % | 49 % | 37 % | 57 % | 19 % |
| Zufällig gemischt | 35 % | 12 % | 47 % | 55 % | 38 % | 35 % | 52 % | 17 % |
| Reagierend wie ein Mensch | 41 % | 11 % | 49 % | 56 % | 42 % | 42 % | 58 % | 21 % |
| Reagierend ohne Fehler | 44 % | 10 % | 50 % | 57 % | 42 % | 46 % | 60 % | 26 % |
| Orakel (Obergrenze) | 65 % | 10 % | 57 % | 65 % | 48 % | 72 % | 80 % | 40 % |

Unsicherheit bei 1000 Matches: etwa ±3 Prozentpunkte bei den Siegen (95 %).

**Spannung** (aus Sicht aller Matches dieser Spielweise)

| Spielweise | eng (beide ≥ 11) | Rückstand von 6+ Runden | davon gedreht oder gerettet |
| --- | --- | --- | --- |
| Default offen, Standard (stur) | 25 % | 60 % | 13 % |
| Rush offen, Standard (stur) | 22 % | 64 % | 9 % |
| Rush B, Standard (stur) | 21 % | 62 % | 9 % |
| Zufällig gemischt | 24 % | 59 % | 15 % |
| Reagierend wie ein Mensch | 23 % | 59 % | 13 % |
| Reagierend ohne Fehler | 23 % | 61 % | 12 % |
| Orakel (Obergrenze) | 23 % | 65 % | 11 % |

**Gegner-Anpassung: Siegquote im Angriff gegen Kraken, 1. bis 4. Match der Saison**

| Spielweise | 1. | 2. | 3. | 4. |
| --- | --- | --- | --- | --- |
| Default offen, Standard (stur) | 57 % | 58 % | 56 % | 54 % |
| Rush offen, Standard (stur) | 65 % | 65 % | 62 % | 63 % |
| Rush B, Standard (stur) | 46 % | 45 % | 44 % | 45 % |
| Zufällig gemischt | 59 % | 56 % | 52 % | 55 % |
| Reagierend wie ein Mensch | 58 % | 59 % | 54 % | 56 % |
| Reagierend ohne Fehler | 58 % | 59 % | 57 % | 56 % |
| Orakel (Obergrenze) | 68 % | 68 % | 68 % | 67 % |

_Dauer bis hier: 218 s_

## 3. Timeout

Erste Lage, in der Nordwind 4 Runden in Folge verloren hat. Gleiche Seeds, einmal ohne Timeout, einmal mit jedem Vorschlag. 150 Matches pro Gegner, Nordwind spielt „Default offen“.

| Lage | Fälle | ohne Timeout | Vorschlag 1 | Vorschlag 2 | Vorschlag 3 | Matchpunkte ohne → beste Wahl |
| --- | --- | --- | --- | --- | --- | --- |
| streak | 168 | 47 % | 47 % | 43 % | 47 % | 32 % → 33 % |
| sameSite | 104 | 42 % | 21 % | 33 % | 42 % | 38 % → 38 % |
| stack | 1 | 0 % | 33 % | 33 % | 0 % | 0 % → 0 % |

(Rundenquote der nächsten 3 Runden. Matchpunkte: Sieg 1, Unentschieden 0,5.)

## 4. Kaufentscheidung

Erste Runde nach der Pistolrunde, in der Nordwind knapp bei Kasse ist. Einmal so, wie die Kaufregeln entscheiden, einmal erzwungen Eco, einmal erzwungen Force. 150 Matches pro Gegner.

| Lage | Fälle | nach Regel | Eco erzwungen | Force erzwungen | Matchpunkte Regel / Eco / Force |
| --- | --- | --- | --- | --- | --- |
| Regel wählt force | 450 | 49 % | 45 % | 49 % | 59 % / 57 % / 59 % |

**Kaufregeln über ganze Matches** (Matchpunkte gegen alle drei Gegner)

| Kaufregeln | Matchpunkte |
| --- | --- |
| Standard (alle drei an außer AWP) | 58 % |
| nie unter 2.000 sparen | 57 % |
| kein Force nach verlorener Pistole | 56 % |
| AWP nur bei Vollkauf | 59 % |

## 5. Was die Simulation an ehrlichen Ereignissen liefert

stack: 6, execute: 19, kill: 144, rotate: 17, plant: 14, defuse: 4, explode: 1, fake: 1

_Gesamtdauer: 246 s_



## 6. Runde gegen Match: Was bedeutet ein Vorteil pro Runde fürs ganze Match?

| Runden-Siegchance | Match gewonnen | unentschieden | Matchpunkte |
| --- | --- | --- | --- |
| 42 % | 16 % | 12 % | 22 % |
| 46 % | 27 % | 15 % | 35 % |
| 50 % | 42 % | 16 % | 50 % |
| 52 % | 50 % | 16 % | 58 % |
| 54 % | 58 % | 15 % | 65 % |
| 56 % | 65 % | 14 % | 72 % |
| 58 % | 72 % | 12 % | 78 % |
| 62 % | 84 % | 8 % | 88 % |

## 7. Wie lange dauert ein Match auf dem iPhone?

| Tempo | alle Kraken-Matches | enge (beide ≥ 11) | klare (Verlierer ≤ 6) |
| --- | --- | --- | --- |
| x1 | 349 s | 417 s | 286 s |
| x2 (Start) | 183 s | 218 s | 150 s |
| x5 | 75 s | 89 s | 62 s |

(60 Matches, davon 17 eng und 20 klar. Ohne Halbzeit-Pause und Timeouts.)

## 8. Wirkt Spieler-Passung?

Angreifer mit allen Werten 10, ein Spieler bekommt +3 auf alle Werte. Gegner: alle 10, Standard. Siegquote im Angriff pro Runde, 3.000 Runden pro Feld.

| +3 für | rush (Basis 47 %) | default (Basis 45 %) | split (Basis 47 %) | fake (Basis 52 %) | Spanne |
| --- | --- | --- | --- | --- | --- |
| Entry | +2 | +3 | +2 | +2 | +1 |
| AWP | +2 | +2 | +3 | +2 | +1 |
| Lurker | +2 | +2 | +3 | +3 | +1 |
| Support | +2 | +2 | +2 | +2 | +0 |
| Ingame-Leader | +2 | +2 | +2 | +2 | +0 |

(Gewinn in Prozentpunkten pro Runde. „Spanne“: wie stark der Nutzen des Spielers von der Taktik abhängt.)

**Wette auf eine Person: Siegquote im Angriff, wenn dieser Spieler als Erster stirbt** (Basis-Team, gegen Standard)

| stirbt zuerst | rush | default | split | fake |
| --- | --- | --- | --- | --- |
| Entry | 31 % (810) | 40 % (497) | 37 % (335) | 39 % (380) |
| AWP | 31 % (113) | 27 % (495) | 29 % (549) | 38 % (407) |
| Lurker | 35 % (457) | – | 29 % (466) | 49 % (360) |
| Support | 34 % (245) | 43 % (485) | 47 % (343) | 51 % (351) |
| Ingame-Leader | 29 % (97) | 28 % (530) | 43 % (327) | 41 % (432) |

(Erster Tod im Team der Angreifer. In Klammern: wie oft das vorkam.)

## 9. Abklingen: Wie lange hält ein Vorteil, wenn der Gegner sich anpasst?

Nordwind greift in der Angriffshälfte erst 6 Runden B an, dann entweder weiter B oder plötzlich A. Siegquote pro Runde der Hälfte, 300 Matches pro Gegner.

**Kraken (passt sich schnell an)**

| Runde der Hälfte | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| bleibt B | 57 % | 49 % | 46 % | 45 % | 41 % | 42 % | 39 % | 40 % | 38 % | 40 % | 41 % | 40 % |
| wechselt auf A | 57 % | 49 % | 46 % | 45 % | 41 % | 42 % | 56 % | 65 % | 56 % | 50 % | 49 % | 47 % |

**Ostwall (passt sich mittel an)**

| Runde der Hälfte | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| bleibt B | 59 % | 58 % | 57 % | 51 % | 53 % | 46 % | 48 % | 47 % | 45 % | 45 % | 44 % | 45 % |
| wechselt auf A | 59 % | 58 % | 57 % | 51 % | 53 % | 46 % | 62 % | 67 % | 57 % | 54 % | 51 % | 47 % |



