import { expect, it } from 'vitest'
import { aiEinstudiert, aiPlanner, simplePlanner } from '../sim/ai'
import { DEFAULT_RULES, Match } from '../sim/match'
import { KRAKEN, NORDWIND } from '../sim/teams'
import { highlightReason } from './highlights'

it('zeigt pro Match nur etwa ein Drittel der Runden', () => {
  let shown = 0
  let total = 0
  for (let seed = 1; seed <= 40; seed++) {
    const m = new Match({
      seed,
      teams: [NORDWIND, KRAKEN],
      planners: [simplePlanner, aiPlanner('kraken')],
      buyRules: [DEFAULT_RULES, DEFAULT_RULES],
      einstudiert: [{}, aiEinstudiert('kraken')],
    })
    m.playAll()
    m.rounds.forEach((r, k) => {
      total++
      if (highlightReason(r, m.rounds.slice(0, k), [], [NORDWIND, KRAKEN], k === m.rounds.length - 1)) shown++
    })
  }
  const share = shown / total
  expect(share).toBeGreaterThan(0.2)
  expect(share).toBeLessThan(0.4)
})
