import { describe, expect, it } from 'vitest'
import { simplePlanner } from '../sim/ai'
import { DEFAULT_RULES, simulateMatch } from '../sim/match'
import { KRAKEN, NORDWIND } from '../sim/teams'
import { QUIET_FACTOR, SPEED_RATE, aliveCounts, frameAt, paceAt } from './playback'

const m = simulateMatch({ seed: 77, teams: [NORDWIND, KRAKEN], planners: [simplePlanner, simplePlanner], buyRules: [DEFAULT_RULES, DEFAULT_RULES], einstudiert: [{}, {}] })
const teams = [NORDWIND, KRAKEN] as [typeof NORDWIND, typeof KRAKEN]

describe('Abspielen', () => {
  it('blendet zwischen zwei Bildern weich über', () => {
    const r = m.rounds[3]
    const f0 = frameAt(r, 10)
    const f1 = frameAt(r, 10.5)
    const mid = frameAt(r, 10.25)
    for (let i = 0; i < 10; i++) {
      if (f0.p[i][2] === 0 || f1.p[i][2] === 0) continue
      expect(mid.p[i][0]).toBeCloseTo((f0.p[i][0] + f1.p[i][0]) / 2, 5)
    }
  })

  it('zählt am Rundenende die Überlebenden richtig', () => {
    for (const r of m.rounds) {
      const end = frameAt(r, r.duration)
      const [a, b] = aliveCounts(end)
      if (r.reason === 'eliminiert') expect(r.winner === 0 ? b : a).toBe(0)
    }
  })

  it('spult ruhige Phasen schneller ab als Duelle', () => {
    const r = m.rounds.find((x) => x.events.some((e) => e.type === 'kill' && e.t > 20))!
    const kill = r.events.find((e) => e.type === 'kill' && e.t > 20)!
    const near = paceAt(r, kill.t, frameAt(r, kill.t), teams)
    const quiet = paceAt(r, 2, frameAt(r, 2), teams)
    expect(quiet.factor).toBeGreaterThan(near.factor)
  })

  it('erkennt einen Clutch und wird langsamer', () => {
    let found = false
    for (const r of m.rounds)
      for (let t = 0; t < r.duration; t += 0.5) {
        const f = frameAt(r, t)
        const [a, b] = aliveCounts(f)
        if ((a === 1 && b >= 2) || (b === 1 && a >= 2)) {
          const p = paceAt(r, t, f, teams)
          expect(p.note).toMatch(/^1 gegen \d · /)
          expect(p.factor).toBeLessThanOrEqual(0.5)
          found = true
        }
      }
    expect(found).toBe(true)
  })

  it('ein Match dauert bei x2 etwa zwei bis drei Minuten', () => {
    const BANNER = 1.4
    let total = 0
    for (const r of m.rounds) {
      for (let t = 0; t < r.duration + 1; t += 0.1) {
        const f = frameAt(r, t)
        total += 0.1 / (SPEED_RATE[2] * paceAt(r, t, f, teams).factor)
      }
      total += BANNER
    }
    expect(total).toBeGreaterThan(100)
    expect(total).toBeLessThan(200)
    expect(QUIET_FACTOR).toBeGreaterThan(1)
  })
})
