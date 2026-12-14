import { expect, it } from 'vitest'
import { aiEinstudiert, aiPlanner } from './ai'
import { DEFAULT_RULES, Match } from './match'
import { MAX_QUESTIONS, QUESTION_GAP, askCoach } from './question'
import { KRAKEN, NORDWIND } from './teams'
import { DEFAULT_SETTINGS, applyMain, plannerFor } from '../state/tactics'

it('mrtz fragt selten, mit Abstand und nie öfter als erlaubt', () => {
  const s = applyMain({ ...DEFAULT_SETTINGS, picked: ['default', 'split-b', 'rush-b'] })
  const picked = s.picked.map((id) => s.book.find((b) => b.id === id)!)
  let total = 0
  for (let seed = 1; seed <= 30; seed++) {
    const m = new Match({
      seed,
      teams: [NORDWIND, KRAKEN],
      planners: [plannerFor(s), aiPlanner('kraken')],
      buyRules: [s.buyRules, DEFAULT_RULES],
      einstudiert: [s.einstudiert, aiEinstudiert('kraken')],
    })
    const asked: number[] = []
    while (!m.finished) {
      const q = askCoach(m, 0, picked, asked)
      if (q) {
        expect(q.answers).toHaveLength(2)
        asked.push(m.nextRound)
        m.coachCall(0, q.answers[0].effect, q.answers[0].note)
      }
      m.playRound()
    }
    expect(asked.length).toBeLessThanOrEqual(MAX_QUESTIONS)
    for (let k = 1; k < asked.length; k++) expect(asked[k] - asked[k - 1]).toBeGreaterThanOrEqual(QUESTION_GAP)
    expect(asked).not.toContain(13)
    total += asked.length
  }
  // Etwa zwei bis vier Fragen pro Match
  expect(total / 30).toBeGreaterThan(1.5)
  expect(total / 30).toBeLessThan(4)
})
