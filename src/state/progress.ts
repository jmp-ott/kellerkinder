// Entwicklung der eigenen Spieler: im Browser gespeichert.

import type { Progress } from '../sim/progress'

const KEY = 'kellerkinder.fortschritt.v1'

export function loadProgress(): Progress {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Progress
  } catch {
    return {}
  }
}

export function saveProgress(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    // Privater Modus oder voller Speicher: dann nur für diese Sitzung
  }
}
