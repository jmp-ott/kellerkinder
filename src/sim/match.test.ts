import { describe, expect, it } from 'vitest'
import { simplePlanner } from './ai'
import { DEFAULT_RULES, HALF, MAX_ROUNDS, WIN_ROUNDS, simulateMatch } from './match'
import { KRAKEN, NORDWIND } from './teams'

const play = (seed: number) =>
  simulateMatch({ seed, teams: [NORDWIND, KRAKEN], planners: [simplePlanner, simplePlanner], buyRules: [DEFAULT_RULES, DEFAULT_RULES], einstudiert: [{}, {}] })

describe('Match', () => {
  it('gleicher Seed ergibt exakt dasselbe Match', () => {
    expect(JSON.stringify(play(123).rounds)).toBe(JSON.stringify(play(123).rounds))
  })

  it('anderer Seed ergibt ein anderes Match', () => {
    expect(JSON.stringify(play(1).rounds)).not.toBe(JSON.stringify(play(2).rounds))
  })

  it('endet bei 13 Siegen oder nach 24 Runden', () => {
    for (let s = 1; s <= 30; s++) {
      const m = play(s)
      const [a, b] = m.score
      expect(m.rounds.length).toBeLessThanOrEqual(MAX_ROUNDS)
      expect(Math.max(a, b) === WIN_ROUNDS || (a === 12 && b === 12)).toBe(true)
      if (m.winner === null) expect(m.rounds.length).toBe(MAX_ROUNDS)
    }
  })

  it('wechselt nach 12 Runden die Seiten', () => {
    const m = play(5)
    expect(m.rounds[0].tIdx).toBe(m.rounds[HALF - 1].tIdx)
    if (m.rounds.length > HALF) expect(m.rounds[HALF].tIdx).not.toBe(m.rounds[0].tIdx)
  })

  it('jede Runde hat Bilder für alle zehn Spieler und ein Ende', () => {
    const m = play(9)
    for (const r of m.rounds) {
      expect(r.frames.length).toBeGreaterThan(5)
      for (const f of r.frames) expect(f.p.length).toBe(10)
      expect(['eliminiert', 'zeit', 'explodiert', 'entschaerft']).toContain(r.reason)
    }
  })

  it('Geld bleibt im erlaubten Rahmen', () => {
    const m = play(11)
    for (const r of m.rounds) for (const v of Object.values(r.moneyAfter)) expect(v).toBeGreaterThanOrEqual(0)
    for (const r of m.rounds) for (const v of Object.values(r.moneyAfter)) expect(v).toBeLessThanOrEqual(16000)
  })
})
