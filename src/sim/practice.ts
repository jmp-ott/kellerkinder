// Einstudiert: Taktiken sitzen besser, je öfter sie gespielt werden.

import type { RoundLog, TacticId } from './types'

/** Prozentpunkte pro gespielter Runde: etwa 1 Punkt pro zwei Runden */
export const PRACTICE_PER_ROUND = 0.5

export type Einstudiert = Record<TacticId, number>

/** Neue Werte nach einem Match. Nichts verfällt, höchstens 100. */
export function practiceFromMatch(einst: Einstudiert, rounds: RoundLog[], team: 0 | 1): Einstudiert {
  const used: Partial<Record<TacticId, number>> = {}
  for (const r of rounds) {
    const t = r.plans[team].tactic
    used[t] = (used[t] ?? 0) + 1
  }
  const out = { ...einst }
  for (const [t, n] of Object.entries(used) as [TacticId, number][]) out[t] = Math.min(100, Math.round((out[t] ?? 0) + n * PRACTICE_PER_ROUND))
  return out
}
