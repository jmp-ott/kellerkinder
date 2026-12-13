import { describe, expect, it } from 'vitest'
import { AUFGABE_NAME, classify, fit, setupFromTactic, type Aufgabe } from './setup'
import { NORDWIND } from './teams'

describe('Taktikbuch', () => {
  it('jede alte Taktik wird als Vorlage wiedererkannt', () => {
    for (const t of ['rush', 'default', 'split', 'fake'] as const)
      for (const s of ['A', 'B'] as const) expect(classify(setupFromTactic(t, s, NORDWIND.players))).toBe(t)
  })

  it('jeder Spieler hat Aufgaben, die ihm liegen, und solche, die ihm nicht liegen', () => {
    for (const p of NORDWIND.players) {
      const f = (Object.keys(AUFGABE_NAME) as Aufgabe[]).map((a) => fit(p, a))
      expect(Math.abs(f.reduce((s, v) => s + v, 0) / f.length)).toBeLessThan(0.15)
      expect(Math.max(...f) - Math.min(...f)).toBeGreaterThan(0.8)
    }
  })

  it('der Entry passt am besten als Erster', () => {
    const f1nn = NORDWIND.players.find((p) => p.role === 'entry')!
    expect(fit(f1nn, 'erster')).toBeGreaterThan(fit(f1nn, 'lurk'))
  })
})
