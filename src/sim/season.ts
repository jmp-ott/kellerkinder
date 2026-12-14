// Mini-Saison: 4 Teams, 10 Spieltage, Tabelle und das Gedächtnis der Gegner.

import { aiEinstudiert, aiPlanner, type OpponentMemory } from './ai'
import { DEFAULT_RULES, simulateMatch, type Match } from './match'
import { createRng } from './rng'
import { addMatch, type StatsBook } from './stats'
import { AI_TEAMS, KRAKEN, OSTWALL, ROTFUCHS } from './teams'
import type { Site, Team } from './types'

export const OWN_ID = 'nordwind'
export const DAYS = 10
export const POINTS = { win: 2, draw: 1, loss: 0 }

/** Gegner von Nordwind an den Spieltagen 1 bis 10 */
const ORDER = [KRAKEN, OSTWALL, ROTFUCHS, KRAKEN, OSTWALL, ROTFUCHS, KRAKEN, OSTWALL, ROTFUCHS, KRAKEN].map((t) => t.id)

export interface Fixture {
  day: number
  home: string
  away: string
}

export interface Result extends Fixture {
  score: [number, number]
  rounds: number
  /** Wohin Nordwind in diesem Match angegriffen hat */
  targets?: Record<Site, number>
  /** Wie oft Nordwind dabei gerusht hat */
  rushes?: number
}

export interface Season {
  version: 1
  number: number
  seed: number
  /** Gespielte Spieltage */
  day: number
  results: Result[]
  /** Statistiken aller Spieler der Liga in dieser Saison */
  stats?: StatsBook
}

export function newSeason(seed = Math.floor(Math.random() * 1e9), number = 1): Season {
  return { version: 1, number, seed, day: 0, results: [] }
}

export function fixtures(day: number): [Fixture, Fixture] {
  const opp = ORDER[day - 1]
  const rest = AI_TEAMS.map((t) => t.id).filter((id) => id !== opp)
  return [
    { day, home: OWN_ID, away: opp },
    { day, home: rest[day % 2], away: rest[(day + 1) % 2] },
  ]
}

export const teamById = (id: string, own: Team): Team => (id === OWN_ID ? own : AI_TEAMS.find((t) => t.id === id)!)

/** Fester Zufallswert pro Spieltag: Ein abgebrochenes Match startet gleich neu */
export const matchSeed = (s: Season, day: number, game: 0 | 1) => createRng(s.seed + day * 7919 + game * 104729).int(0, 1e9)

// ---------- Gedächtnis ----------

/** Gegen dieses Team zählt ein früherer Angriff halb, gegen andere ein Viertel */
export const MEMORY_WEIGHT = { self: 0.5, others: 0.25 }

/** Was ein Gegner über eure Angriffe weiß */
export function memoryFor(s: Season, oppId: string): OpponentMemory {
  const m = { A: 0, B: 0, rush: 0 }
  for (const r of s.results) {
    if (!r.targets) continue
    const w = r.away === oppId || r.home === oppId ? MEMORY_WEIGHT.self : MEMORY_WEIGHT.others
    m.A += r.targets.A * w
    m.B += r.targets.B * w
    m.rush += (r.rushes ?? 0) * w
  }
  return m
}

/** Eure Angriffe in den letzten Matches */
export function recentTargets(s: Season, last = 5): { matches: number; favourite: Site; favMatches: number; share: number } {
  const own = s.results.filter((r) => r.targets).slice(-last)
  let A = 0
  let B = 0
  let favA = 0
  let favB = 0
  for (const r of own) {
    A += r.targets!.A
    B += r.targets!.B
    if (r.targets!.A > r.targets!.B) favA++
    else if (r.targets!.B > r.targets!.A) favB++
  }
  const favourite: Site = A >= B ? 'A' : 'B'
  return { matches: own.length, favourite, favMatches: favourite === 'A' ? favA : favB, share: A + B ? Math.max(A, B) / (A + B) : 0.5 }
}

/** Die Angriffsziele eines Teams aus einem fertigen Match */
export function targetsOf(m: Match, team: 0 | 1): Record<Site, number> {
  const t = { A: 0, B: 0 }
  for (const r of m.rounds) if (r.tIdx === team) t[r.tTarget]++
  return t
}

// ---------- Ergebnisse eintragen ----------

/** Trägt euer Match ein und simuliert das andere Match des Spieltags */
export function recordDay(s: Season, own: Team, m: Match): Season {
  const day = s.day + 1
  const [mine, other] = fixtures(day)
  const res: Result = {
    ...mine,
    score: [...m.score] as [number, number],
    rounds: m.rounds.length,
    targets: targetsOf(m, 0),
    rushes: m.rounds.filter((r) => r.tIdx === 0 && r.plans[0].tactic === 'rush').length,
  }
  const a = teamById(other.home, own)
  const b = teamById(other.away, own)
  const ai = simulateMatch({
    seed: matchSeed(s, day, 1),
    teams: [a, b],
    planners: [aiPlanner(a.style!), aiPlanner(b.style!)],
    buyRules: [DEFAULT_RULES, DEFAULT_RULES],
    einstudiert: [aiEinstudiert(a.style!), aiEinstudiert(b.style!)],
    autoTimeout: [true, true],
  })
  const res2: Result = { ...other, score: [...ai.score] as [number, number], rounds: ai.rounds.length }
  const opp = teamById(mine.home === OWN_ID ? mine.away : mine.home, own)
  let stats = addMatch(s.stats ?? {}, m.rounds, [own, opp], m.winner)
  stats = addMatch(stats, ai.rounds, [a, b], ai.winner)
  return { ...s, day, results: [...s.results, res, res2], stats }
}

// ---------- Tabelle ----------

export interface Row {
  id: string
  played: number
  won: number
  drawn: number
  lost: number
  roundsFor: number
  roundsAgainst: number
  points: number
}

export function table(s: Season): Row[] {
  const rows: Record<string, Row> = {}
  for (const id of [OWN_ID, ...AI_TEAMS.map((t) => t.id)]) rows[id] = { id, played: 0, won: 0, drawn: 0, lost: 0, roundsFor: 0, roundsAgainst: 0, points: 0 }
  for (const r of s.results) {
    const sides: [string, number, number][] = [
      [r.home, r.score[0], r.score[1]],
      [r.away, r.score[1], r.score[0]],
    ]
    for (const [id, f, a] of sides) {
      const row = rows[id]
      row.played++
      row.roundsFor += f
      row.roundsAgainst += a
      if (f > a) {
        row.won++
        row.points += POINTS.win
      } else if (f === a) {
        row.drawn++
        row.points += POINTS.draw
      } else {
        row.lost++
        row.points += POINTS.loss
      }
    }
  }
  return Object.values(rows).sort((x, y) => y.points - x.points || y.roundsFor - y.roundsAgainst - (x.roundsFor - x.roundsAgainst) || y.roundsFor - x.roundsFor)
}

export const finished = (s: Season) => s.day >= DAYS

// ---------- Szene-Ticker ----------

/** Kurze Meldungen zu den letzten Spieltagen, neueste zuerst */
export function ticker(s: Season, own: Team, max = 4): { text: string; day: number }[] {
  const out: { text: string; day: number }[] = []
  const name = (id: string) => teamById(id, own).name.split(' ')[0]
  const streak = (id: string, upTo: number, lost: boolean) => {
    let n = 0
    for (let d = upTo; d >= 1; d--) {
      const r = s.results.find((x) => x.day === d && (x.home === id || x.away === id))
      if (!r) break
      const [f, a] = r.home === id ? r.score : [r.score[1], r.score[0]]
      if (lost ? f < a : f > a) n++
      else break
    }
    return n
  }
  const WORD = ['', 'ersten', 'zweiten', 'dritten', 'vierten', 'fünften', 'sechsten', 'siebten', 'achten', 'neunten', 'zehnten']
  for (const r of [...s.results].reverse()) {
    const [h, a] = r.score
    const win = h > a ? r.home : h < a ? r.away : null
    const lose = h > a ? r.away : h < a ? r.home : null
    if (!win || !lose) out.push({ day: r.day, text: `${name(r.home)} und ${name(r.away)} trennen sich ${h}:${a}` })
    else {
      const ls = streak(lose, r.day, true)
      const ws = streak(win, r.day, false)
      const hi = Math.max(h, a)
      const lo = Math.min(h, a)
      if (ls >= 3) out.push({ day: r.day, text: `${name(lose)} verliert den ${WORD[ls]} Spieltag in Folge` })
      else if (ws >= 3) out.push({ day: r.day, text: `${name(win)} gewinnt zum ${WORD[ws]} Mal in Folge` })
      else if (lo <= 5) out.push({ day: r.day, text: `${name(win)} überrollt ${name(lose)} ${hi}:${lo}` })
      else if (hi - lo <= 2) out.push({ day: r.day, text: `Knapp: ${name(win)} schlägt ${name(lose)} ${hi}:${lo}` })
      else out.push({ day: r.day, text: `${name(win)} schlägt ${name(lose)} ${hi}:${lo}` })
    }
    if (out.length >= max) break
  }
  return out
}
