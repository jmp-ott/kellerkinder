// Highlights: Nur die Runden zeigen, in denen etwas passiert. Der Rest läuft als kurze Zeile durch.

import { HALF, MAX_ROUNDS } from '../sim/match'
import type { RoundLog, Team } from '../sim/types'
import { isMatchball } from './playback'

export type HighlightReason = 'pistole' | 'frage' | 'clutch' | 'eco' | 'retake' | 'serie' | 'matchball' | 'ende'

export const REASON_LABEL: Record<HighlightReason, string> = {
  pistole: 'Pistolenrunde',
  frage: 'Deine Entscheidung',
  clutch: 'Clutch',
  eco: 'Sieg mit wenig Geld',
  retake: 'Bombe zurückgeholt',
  serie: 'Serie gerissen',
  matchball: 'Matchball',
  ende: 'Letzte Runde',
}

/** Diese Gründe verraten nichts über den Ausgang und dürfen schon während der Runde stehen */
export const SAFE_BEFORE: HighlightReason[] = ['pistole', 'frage', 'matchball', 'ende']

/** Warum diese Runde sehenswert ist, oder null. `asked`: Runden, vor denen mrtz gefragt hat. */
export function highlightReason(r: RoundLog, before: RoundLog[], asked: number[], teams: [Team, Team], finished: boolean): HighlightReason | null {
  if (asked.includes(r.number)) return 'frage'
  if (finished || r.number === MAX_ROUNDS) return 'ende'
  if (r.number === 1 || r.number === HALF + 1) return 'pistole'
  if (isMatchball(r)) return 'matchball'
  const w = r.winner
  const loser = (1 - w) as 0 | 1
  // Clutch: Der Letzte des Siegers erledigt danach noch mindestens zwei
  const kills = r.events.flatMap((e) => (e.type === 'kill' ? [e] : []))
  const dead = new Set(kills.map((e) => e.victim))
  const alive = teams[w].players.filter((p) => !dead.has(p.id))
  if (alive.length === 1) {
    const mates = teams[w].players.filter((p) => p.id !== alive[0].id).map((p) => p.id)
    const lastMate = Math.max(0, ...kills.filter((e) => mates.includes(e.victim)).map((e) => e.t))
    if (kills.filter((e) => e.killer === alive[0].id && e.t >= lastMate).length >= 2) return 'clutch'
  }
  if (r.buys[w] === 'eco' && r.buys[loser] === 'full') return 'eco'
  // Retake: Die Bombe lag, und ein einzelner Verteidiger holt sie zurück
  if (r.planted && r.reason === 'entschaerft' && alive.length === 1) return 'retake'
  const prev = before.slice(-4)
  if (prev.length === 4 && prev.every((x) => x.winner === loser)) return 'serie'
  return null
}

/** Ab wann sich eine Highlight-Runde lohnt: kurz vor dem ersten Kampf */
export function startAt(r: RoundLog): number {
  const first = r.events.find((e) => e.type === 'kill' || e.type === 'execute')
  return first ? Math.max(0, first.t - 4) : 0
}
