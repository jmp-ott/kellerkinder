// Spielstand: Saison im Browser, dazu Export und Import des ganzen Spielstands als Datei.

import type { Progress } from '../sim/progress'
import { DAYS, newSeason, type Season } from '../sim/season'
import { loadProgress, saveProgress } from './progress'
import { loadSettings, saveSettings, type TacticSettings } from './tactics'

const KEY = 'kellerkinder.saison.v1'

export function loadSeason(): Season {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = JSON.parse(raw) as Season
      if (s.version === 1 && Array.isArray(s.results)) return s
    }
  } catch {
    // kaputter Spielstand: neue Saison
  }
  const s = newSeason()
  saveSeason(s)
  return s
}

export function saveSeason(s: Season) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // Privater Modus oder voller Speicher
  }
}

export interface SaveFile {
  spiel: 'kellerkinder'
  version: 1
  gespeichert: string
  season: Season
  settings: TacticSettings
  progress: Progress
}

/** Lädt den ganzen Spielstand als Datei herunter */
export function exportSave() {
  const file: SaveFile = {
    spiel: 'kellerkinder',
    version: 1,
    gespeichert: new Date().toISOString(),
    season: loadSeason(),
    settings: loadSettings(),
    progress: loadProgress(),
  }
  const blob = new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `kellerkinder-saison${file.season.number}-spieltag${file.season.day}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Prüft eine Datei und übernimmt sie; liefert eine Fehlermeldung oder null */
export function importSave(text: string): string | null {
  let f: SaveFile
  try {
    f = JSON.parse(text) as SaveFile
  } catch {
    return 'Die Datei ist kein Kellerkinder-Spielstand.'
  }
  if (f?.spiel !== 'kellerkinder' || f.version !== 1) return 'Die Datei ist kein Kellerkinder-Spielstand.'
  const s = f.season
  if (!s || s.version !== 1 || !Array.isArray(s.results) || typeof s.day !== 'number' || s.day < 0 || s.day > DAYS || typeof s.seed !== 'number')
    return 'Der Spielstand ist beschädigt.'
  saveSeason(s)
  if (f.settings) saveSettings(f.settings)
  if (f.progress && typeof f.progress === 'object') saveProgress(f.progress)
  return null
}

/** Alles zurück auf Anfang, für eine neue Saison */
export function resetAll(number = 1) {
  try {
    localStorage.removeItem('kellerkinder.taktik.v1')
    localStorage.removeItem('kellerkinder.fortschritt.v1')
  } catch {
    // egal
  }
  saveSeason(newSeason(undefined, number))
}
