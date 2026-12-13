# Kellerkinder

E-Sport-Managerspiel fürs iPhone (Arbeitstitel). Du gründest im Spielzimmer einen Clan aus fünf Unbekannten und führst ihn als Besitzer nach oben. Alle Namen von Teams, Spielern und Maps sind erfunden.

Gerade in Arbeit: der Match-Prototyp (`docs/ERSTER-AUFTRAG.md`).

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
| `src/ui/` | Bildschirme in React und Tailwind |
| `docs/` | Konzept, Auftrag und Design-Entwürfe |
