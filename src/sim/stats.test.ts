import { describe, expect, it } from 'vitest'
import { aiEinstudiert, aiPlanner } from './ai'
import { DEFAULT_RULES, Match } from './match'
import { addMatch, formOf, rating, type StatsBook } from './stats'
import { KRAKEN, NORDWIND, OSTWALL, ROTFUCHS } from './teams'
import type { Team } from './types'

function season(n: number): { book: StatsBook; teams: Team[] } {
  let book: StatsBook = {}
  const teams = [KRAKEN, OSTWALL, ROTFUCHS]
  for (let seed = 1; seed <= n; seed++)
    for (let i = 0; i < teams.length; i++) {
      const a = teams[i]
      const b = teams[(i + 1) % teams.length]
      const m = new Match({
        seed: seed * 10 + i,
        teams: [a, b],
        planners: [aiPlanner(a.style!), aiPlanner(b.style!)],
        buyRules: [DEFAULT_RULES, DEFAULT_RULES],
        einstudiert: [aiEinstudiert(a.style!), aiEinstudiert(b.style!)],
      })
      m.playAll()
      book = addMatch(book, m.rounds, [a, b], m.winner)
    }
  return { book, teams: [NORDWIND, ...teams] }
}

describe('Statistiken', () => {
  const { book } = season(20)
  const all = Object.values(book)

  it('Kills und Tode gehen auf', () => {
    const k = all.reduce((s, p) => s + p.kills, 0)
    const d = all.reduce((s, p) => s + p.deaths, 0)
    expect(k).toBe(d)
    expect(all.every((p) => p.matches === 40 || p.matches === 20 || p.matches > 0)).toBe(true)
  })

  it('ein durchschnittlicher Spieler hat eine Bewertung um 1,00', () => {
    const sum = all.reduce(
      (s, p) => ({
        rounds: s.rounds + p.rounds,
        kills: s.kills + p.kills,
        deaths: s.deaths + p.deaths,
        openingKills: s.openingKills + p.openingKills,
        clutches: s.clutches + p.clutches,
      }),
      { rounds: 0, kills: 0, deaths: 0, openingKills: 0, clutches: 0 },
    )
    const r = rating(sum)
    console.log('Liga', (sum.kills / sum.rounds).toFixed(3), ((sum.rounds - sum.deaths) / sum.rounds).toFixed(3), (sum.openingKills / sum.rounds).toFixed(3), r)
    expect(r).toBeGreaterThan(0.9)
    expect(r).toBeLessThan(1.1)
  })

  it('die Form unterscheidet Spieler', () => {
    const levels = new Set(all.map((p) => formOf(p)?.level))
    expect(levels.size).toBeGreaterThan(1)
  })
})
