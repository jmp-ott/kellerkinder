# Kellerkinder – Anleitung für Claude Code

Kellerkinder (Arbeitstitel) ist ein E-Sport-Managerspiel fürs iPhone im Geist des alten Browsergames CS-Manager. Du gründest im Spielzimmer einen Clan aus fünf Unbekannten und führst ihn als Besitzer nach oben. Leitsatz: Man soll sich fühlen, als wäre man mittendrin und nicht nur dabei.

## Zuerst lesen

1. `docs/KONZEPT.md` – das ganze Spielkonzept
2. `docs/ERSTER-AUFTRAG.md` – was jetzt gebaut wird: nur der Match-Prototyp
3. `docs/design/DESIGN.md` – Farben, Schriften, Abstände, Bausteine
4. `docs/design/bilder/` und `docs/design/html/` – die Entwürfe der Bildschirme. Die HTML-Dateien lassen sich im Browser öffnen und zeigen den Look genauer als die Bilder (in den Bildern ist eine Ersatzschrift statt Barlow zu sehen).

## So arbeiten wir

- **jmp-ott entscheidet.** Vor jeder größeren Entscheidung fragst du ihn: Aufbau des Projekts, neue Bibliotheken, Spielregeln, alles, was im Konzept nicht festgelegt ist. Kleine technische Details entscheidest du selbst und sagst kurz, was du gewählt hast.
- **Erst planen, dann bauen.** Zu Beginn jeder Aufgabe schreibst du in ein paar Zeilen, was du vorhast, und wartest auf sein Okay.
- **Kleine Schritte.** Nach jedem Schritt soll etwas auf dem iPhone ausprobierbar sein.
- **Ehrlich sein.** jmp-ott will Widerspruch, wenn etwas nicht aufgeht, keine Bestätigung um jeden Preis.
- **Sprache.** jmp-ott schreibt Deutsch, oft per Spracheingabe mit Tippfehlern. Antworte auf Deutsch, kurz und ohne Fachjargon. Texte im Spiel klingen wie echtes Deutsch, nicht übersetzt. Kein Komma vor „und“.
- **Nur erfundene Namen.** Kein „Counter-Strike“, keine echten Orgs, Spieler, Maps, Turniere oder Logos. FACEIT und HLTV sind nur Vorbilder für die Optik, ihr Branding wird nicht übernommen.

## Technik

| Baustein | Wahl |
| --- | --- |
| Grundgerüst | Vite, React, TypeScript |
| Oberfläche | Tailwind |
| Match-Viewer | Three.js (zeichnet nur, simuliert nichts) |
| Simulation | Eigenes TypeScript-Modul ohne Abhängigkeit von React oder Three.js |
| Zufall | Fester Startwert (Seed), damit jedes Match reproduzierbar und testbar ist |
| Tests | Vitest, vor allem für die Simulation und ihre Balance |
| Spielstand | Im Browser speichern, dazu Export und Import als Datei |
| Auf dem iPhone | PWA mit Manifest, damit das Spiel auf den Home-Bildschirm kann |
| Online stellen | GitHub Pages über GitHub Actions, öffentliches Repository `kellerkinder` unter dem Konto jmp-ott |

Das Repository ist öffentlich. Nichts Persönliches hineinschreiben: keine echten Namen, Adressen, E-Mails, Passwörter oder Schlüssel.

Simulation und Darstellung bleiben strikt getrennt: Die Simulation erzeugt ein Protokoll jeder Runde (Positionen, Duelle, Ereignisse), der Viewer spielt dieses Protokoll nur ab. So lässt sich die Simulation testen und später austauschen.

ZenGM (Basketball GM) darf als Vorbild für Saisonsimulation und Spielstände im Browser angeschaut werden. Der Code ist nicht Open Source: nichts davon übernehmen.

## Skills

Installiere vor der ersten Arbeit an der Oberfläche den Design-Skill von Anthropic und nutze ihn für alle Bildschirme:

```
npx skills add https://github.com/anthropics/skills --skill frontend-design
```

Die Entwürfe in `docs/design/` haben Vorrang vor allem, was der Skill vorschlägt.

## Look in einem Satz

Dunkel, Hochformat, mit einer Hand bedienbar: fast schwarzer Grund, Orange für das eigene Team und Wichtiges, Blau für den Gegner, große fette Überschriften in Barlow Condensed, kleine Beschriftungen in Großbuchstaben mit Abstand. Details in `docs/design/DESIGN.md`.
