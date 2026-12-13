// Abspielen eines Rundenprotokolls: Positionen zwischen den Bildern, Tempo und Zeitlupe.
// Rechnet nichts Neues aus, liest nur das Protokoll der Simulation.

import { DT } from '../sim/round'
import { WIN_ROUNDS, MAX_ROUNDS } from '../sim/match'
import type { Frame, RoundLog, Team } from '../sim/types'

export type Speed = 1 | 2 | 5

/** Spiel-Sekunden pro echter Sekunde */
export const SPEED_RATE: Record<Speed, number> = { 1: 3.75, 2: 7.5, 5: 19 }

/** Ruhige Phasen ohne Duelle laufen schneller */
export const QUIET_FACTOR = 2.4

export type Pos = [x: number, y: number, hp: number]

export interface FrameState {
  p: Pos[]
  bomb: [number, number] | null
}

/** Positionen zum Zeitpunkt t, zwischen zwei Bildern weich übergeblendet */
export function frameAt(r: RoundLog, t: number): FrameState {
  const fs = r.frames
  const i = Math.max(0, Math.min(fs.length - 1, Math.floor(t / DT)))
  const a: Frame = fs[i]
  const b: Frame = fs[Math.min(fs.length - 1, i + 1)]
  const k = Math.max(0, Math.min(1, (t - a.t) / DT))
  const p = a.p.map(([x, y, hp], j): Pos => {
    const [x2, y2, hp2] = b.p[j]
    // Wer stirbt, bleibt am Ort liegen
    if (hp2 === 0 || hp === 0) return [x, y, k >= 1 ? hp2 : hp]
    return [x + (x2 - x) * k, y + (y2 - y) * k, hp + (hp2 - hp) * k]
  })
  return { p, bomb: a.bomb ?? null }
}

export function aliveCounts(f: FrameState): [number, number] {
  let a = 0
  let b = 0
  f.p.forEach(([, , hp], i) => {
    if (hp > 0) {
      if (i < 5) a++
      else b++
    }
  })
  return [a, b]
}

/** Spielstand vor einer Runde */
export function scoreBefore(r: RoundLog): [number, number] {
  const s: [number, number] = [...r.score]
  s[r.winner]--
  return s
}

export function isMatchball(r: RoundLog): boolean {
  const [a, b] = scoreBefore(r)
  return a === WIN_ROUNDS - 1 || b === WIN_ROUNDS - 1
}

export const isLastRound = (r: RoundLog) => r.number === MAX_ROUNDS

export interface Pace {
  /** Faktor auf das gewählte Tempo */
  factor: number
  /** Hinweis für die Zeitlupe, etwa „1 gegen 3 · kalle“ */
  note: string | null
  /** Spieler im Clutch (Index 0 bis 9), für den Ring auf der Map */
  clutch: number | null
}

/** Wie schnell gerade abgespielt wird */
export function paceAt(r: RoundLog, t: number, f: FrameState, teams: [Team, Team]): Pace {
  const busy = r.events.some((e) => (e.type === 'kill' || e.type === 'plant' || e.type === 'defuse') && e.t > t - 1.5 && e.t < t + 2.5)
  let factor = busy ? 1 : QUIET_FACTOR
  let note: string | null = null
  let clutch: number | null = null

  const [a, b] = aliveCounts(f)
  const lone = a === 1 && b >= 2 ? 0 : b === 1 && a >= 2 ? 1 : null
  if (lone !== null && t < r.duration) {
    const idx = f.p.findIndex(([, , hp], i) => hp > 0 && (lone === 0 ? i < 5 : i >= 5))
    const nick = teams[lone].players[idx % 5].nick
    note = `1 gegen ${lone === 0 ? b : a} · ${nick}`
    clutch = idx
    factor = Math.min(factor, 1) * 0.5
  } else if (isLastRound(r)) {
    note = 'Letzte Runde'
    factor *= 0.75
  } else if (isMatchball(r)) {
    note = 'Matchball'
    factor *= 0.75
  }
  return { factor, note, clutch }
}
