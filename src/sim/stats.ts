// Statistiken der Spieler über die Saison: was im Match wirklich passiert ist, nicht was die Werte sagen.

import { ROLE_TASK, type Aufgabe } from './setup'
import type { RoundLog, Team } from './types'

export interface PlayerStats {
  matches: number
  wins: number
  draws: number
  rounds: number
  kills: number
  deaths: number
  /** Erster Kill einer Runde */
  openingKills: number
  /** Als Erster der Runde gefallen */
  openingDeaths: number
  /** Als Letzter seines Teams noch mindestens zwei erledigt und die Runde gewonnen */
  clutches: number
  plants: number
  defuses: number
  /** Bewertung der letzten Matches, neueste zuletzt, höchstens zehn */
  ratings: number[]
  /** Kills und Runden im Angriff nach Aufgabe aus dem Taktikbuch */
  tasks: Partial<Record<Aufgabe, { kills: number; rounds: number }>>
}

/** Statistiken aller Spieler der Liga, nach Spieler-ID */
export type StatsBook = Record<string, PlayerStats>

const empty = (): PlayerStats => ({
  matches: 0,
  wins: 0,
  draws: 0,
  rounds: 0,
  kills: 0,
  deaths: 0,
  openingKills: 0,
  openingDeaths: 0,
  clutches: 0,
  plants: 0,
  defuses: 0,
  ratings: [],
  tasks: {},
})

/** Mittelwerte der Liga pro Runde, gemessen über viele simulierte Matches: Damit liegt ein durchschnittlicher Spieler bei 1,00 */
export const LEAGUE_AVG = { kpr: 0.71, survival: 0.29, opening: 0.1 }

/** Bewertung eines Spielers für ein Match oder eine Saison, 1,00 ist Liga-Schnitt */
export function rating(s: Pick<PlayerStats, 'rounds' | 'kills' | 'deaths' | 'openingKills' | 'clutches'>): number {
  if (!s.rounds) return 0
  const kpr = s.kills / s.rounds / LEAGUE_AVG.kpr
  const surv = (s.rounds - s.deaths) / s.rounds / LEAGUE_AVG.survival
  const open = s.openingKills / s.rounds / LEAGUE_AVG.opening
  const clutch = s.clutches / s.rounds
  return Math.round((0.5 * kpr + 0.3 * surv + 0.2 * open + clutch * 3) * 100) / 100
}

/** Wer in dieser Runde einen Clutch gewonnen hat, oder null */
export function clutchOf(r: RoundLog, teams: [Team, Team]): string | null {
  const w = r.winner
  const kills = r.events.flatMap((e) => (e.type === 'kill' ? [e] : []))
  const dead = new Set(kills.map((e) => e.victim))
  const alive = teams[w].players.filter((p) => !dead.has(p.id))
  if (alive.length !== 1) return null
  const mates = teams[w].players.filter((p) => p.id !== alive[0].id).map((p) => p.id)
  const lastMate = Math.max(0, ...kills.filter((e) => mates.includes(e.victim)).map((e) => e.t))
  return kills.filter((e) => e.killer === alive[0].id && e.t >= lastMate).length >= 2 ? alive[0].id : null
}

/** Ein Match in die Statistik eintragen */
export function addMatch(book: StatsBook, rounds: RoundLog[], teams: [Team, Team], winner: 0 | 1 | null): StatsBook {
  const out: StatsBook = { ...book }
  const line: Record<string, PlayerStats> = {}
  teams.forEach((t, ti) =>
    t.players.forEach((p) => {
      const l = empty()
      l.matches = 1
      if (winner === ti) l.wins = 1
      if (winner === null) l.draws = 1
      l.rounds = rounds.length
      line[p.id] = l
    }),
  )
  for (const r of rounds) {
    const kills = r.events.flatMap((e) => (e.type === 'kill' ? [e] : []))
    for (const k of kills) {
      if (line[k.killer]) line[k.killer].kills++
      if (line[k.victim]) line[k.victim].deaths++
    }
    if (kills[0]) {
      if (line[kills[0].killer]) line[kills[0].killer].openingKills++
      if (line[kills[0].victim]) line[kills[0].victim].openingDeaths++
    }
    for (const e of r.events) {
      if (e.type === 'plant' && line[e.player]) line[e.player].plants++
      if (e.type === 'defuse' && line[e.player]) line[e.player].defuses++
    }
    const c = clutchOf(r, teams)
    if (c && line[c]) line[c].clutches++
    // Aufgaben im Angriff: aus dem Taktikbuch oder die übliche der Rolle
    const att = teams[r.tIdx]
    for (const p of att.players) {
      const task = r.plans[r.tIdx].setup?.orders[p.id]?.aufgabe ?? ROLE_TASK[p.role]
      const l = line[p.id]
      const cur = l.tasks[task] ?? { kills: 0, rounds: 0 }
      l.tasks[task] = { kills: cur.kills + kills.filter((k) => k.killer === p.id).length, rounds: cur.rounds + 1 }
    }
  }
  for (const [id, l] of Object.entries(line)) {
    const prev = out[id] ?? empty()
    const tasks = { ...prev.tasks }
    for (const [k, v] of Object.entries(l.tasks) as [Aufgabe, { kills: number; rounds: number }][]) {
      const c = tasks[k] ?? { kills: 0, rounds: 0 }
      tasks[k] = { kills: c.kills + v.kills, rounds: c.rounds + v.rounds }
    }
    out[id] = {
      matches: prev.matches + 1,
      wins: prev.wins + l.wins,
      draws: prev.draws + l.draws,
      rounds: prev.rounds + l.rounds,
      kills: prev.kills + l.kills,
      deaths: prev.deaths + l.deaths,
      openingKills: prev.openingKills + l.openingKills,
      openingDeaths: prev.openingDeaths + l.openingDeaths,
      clutches: prev.clutches + l.clutches,
      plants: prev.plants + l.plants,
      defuses: prev.defuses + l.defuses,
      ratings: [...prev.ratings, rating(l)].slice(-10),
      tasks,
    }
  }
  return out
}

export type FormLevel = 'gut' | 'mittel' | 'schwach'

/** Form aus den letzten fünf Bewertungen */
export function formOf(s?: PlayerStats): { level: FormLevel; value: number } | null {
  if (!s || s.ratings.length === 0) return null
  const last = s.ratings.slice(-5)
  const value = Math.round((last.reduce((a, b) => a + b, 0) / last.length) * 100) / 100
  return { level: value >= 1.08 ? 'gut' : value <= 0.92 ? 'schwach' : 'mittel', value }
}

/** Die Aufgabe, in der ein Spieler pro Runde am meisten trifft (ab fünf Runden) */
export function bestTask(s?: PlayerStats): { task: Aufgabe; kpr: number } | null {
  if (!s) return null
  const list = (Object.entries(s.tasks) as [Aufgabe, { kills: number; rounds: number }][])
    .filter(([, v]) => v.rounds >= 5)
    .map(([task, v]) => ({ task, kpr: v.kills / v.rounds }))
    .sort((a, b) => b.kpr - a.kpr)
  // Erst ab zwei Aufgaben gibt es etwas zu vergleichen
  return list.length >= 2 ? list[0] : null
}
