import { describe, expect, it } from 'vitest'
import { fixedPlanner, SLIDERS_DEFAULT } from './ai'
import { DEFAULT_RULES, simulateMatch } from './match'
import { practiceFromMatch, type Einstudiert } from './practice'
import { KRAKEN, NORDWIND } from './teams'

const start: Einstudiert = { rush: 90, default: 75, split: 40, fake: 20, standard: 75, stack: 60 }

describe('Einstudiert', () => {
  const m = simulateMatch({
    seed: 4,
    teams: [NORDWIND, KRAKEN],
    planners: [
      fixedPlanner({ tactic: 'split', sliders: SLIDERS_DEFAULT }, { tactic: 'stack', sliders: SLIDERS_DEFAULT }),
      fixedPlanner({ tactic: 'default', sliders: SLIDERS_DEFAULT }, { tactic: 'standard', sliders: SLIDERS_DEFAULT }),
    ],
    buyRules: [DEFAULT_RULES, DEFAULT_RULES],
    einstudiert: [start, {}],
  })
  const after = practiceFromMatch(start, m.rounds, 0)

  it('steigt für gespielte Taktiken um etwa einen Punkt pro zwei Runden', () => {
    const splitRounds = m.rounds.filter((r) => r.tIdx === 0).length
    expect(after.split - start.split).toBe(Math.round(splitRounds / 2))
    expect(after.stack).toBeGreaterThan(start.stack)
  })

  it('lässt ungespielte Taktiken unverändert', () => {
    expect(after.rush).toBe(start.rush)
    expect(after.fake).toBe(start.fake)
    expect(after.standard).toBe(start.standard)
  })

  it('geht nie über 100', () => {
    const full = practiceFromMatch({ ...start, split: 99 }, m.rounds, 0)
    expect(full.split).toBe(100)
  })
})
