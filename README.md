# Kellerkinder

E-Sport-Managerspiel fürs iPhone (Arbeitstitel). Du gründest im Spielzimmer einen Clan aus fünf Unbekannten und führst ihn als Besitzer nach oben. Alle Namen von Teams, Spielern und Maps sind erfunden.

Der Match-Prototyp (`docs/ERSTER-AUFTRAG.md`) ist spielbar: eine Mini-Saison mit zehn Matches gegen drei KI-Teams. Was fertig ist, was entschieden wurde und was später kommt, steht in `docs/STAND.md`.

**Spielen:** https://jmp-ott.github.io/kellerkinder/ – auf dem iPhone in Safari öffnen, dann „Teilen“ → „Zum Home-Bildschirm“.

## Entwickeln

```bash
npm install
npm run dev      # lokal starten, auch im WLAN fürs iPhone erreichbar
npm test         # Tests, vor allem für Simulation und Balance
npm run build    # fertige Seite nach dist/
```

Jeder Push auf `main` wird automatisch über GitHub Actions auf GitHub Pages veröffentlicht.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/sim/` | Simulation, reines TypeScript ohne React oder PixiJS, mit festem Seed |
| `src/viewer/` | Match-Viewer in PixiJS, spielt nur das Protokoll der Simulation ab |
| `src/state/` | Spielstand im Browser: Taktik, Fortschritt, Saison, Export und Import |
| `src/ui/` | Bildschirme in React und Tailwind |
| `docs/` | Konzept, Auftrag und Design-Entwürfe |
