import { describe, expect, it } from 'vitest'
import { SLIDERS_DEFAULT, aiEinstudiert, aiPlanner, fixedPlanner } from './ai'
import { DEFAULT_RULES, Match, type Planner } from './match'
import { DAYS, MEMORY_WEIGHT, OWN_ID, finished, fixtures, matchSeed, memoryFor, newSeason, recordDay, table, teamById, ticker, type Season } from './season'
import { KRAKEN, NORDWIND } from './teams'
import type { AttackTactic, Target } from './types'

const EINST = { rush: 90, default: 75, split: 40, fake: 20, standard: 75, stack: 60 }
const rushB = fixedPlanner(
  { tactic: 'rush', sliders: { ...SLIDERS_DEFAULT, ziel: 'B', tempo: 2 } },
  { tactic: 'standard', sliders: SLIDERS_DEFAULT },
)

function playDay(s: Season): Season {
  const day = s.day + 1
  const oppId = fixtures(day)[0].away
  const opp = teamById(oppId, NORDWIND)
  const m = new Match({
    seed: matchSeed(s, day, 0),
    teams: [NORDWIND, opp],
    planners: [rushB, aiPlanner(opp.style!, memoryFor(s, oppId))],
    buyRules: [DEFAULT_RULES, DEFAULT_RULES],
    einstudiert: [EINST, aiEinstudiert(opp.style!)],
    autoTimeout: [false, true],
  }).playAll()
  return recordDay(s, NORDWIND, m)
}

describe('Mini-Saison', () => {
  it('Spielplan: jeder Spieltag mit allen vier Teams, Nordwind 4x Kraken, 3x Ostwall, 3x Rotfuchs', () => {
    const count: Record<string, number> = {}
    for (let d = 1; d <= DAYS; d++) {
      const [a, b] = fixtures(d)
      expect(a.home).toBe(OWN_ID)
      expect(new Set([a.home, a.away, b.home, b.away]).size).toBe(4)
      count[a.away] = (count[a.away] ?? 0) + 1
    }
    expect(count).toEqual({ kraken: 4, ostwall: 3, rotfuchs: 3 })
  })

  it('eine ganze Saison lässt sich spielen, speichern und wieder laden', () => {
    let s = newSeason(42)
    while (!finished(s)) s = playDay(s)
    expect(s.results).toHaveLength(2 * DAYS)
    const t = table(s)
    expect(t).toHaveLength(4)
    expect(t.reduce((n, r) => n + r.played, 0)).toBe(4 * DAYS)
    // Punkte: Sieg 2, Unentschieden 1, Niederlage 0
    for (const r of t) expect(r.points).toBe(2 * r.won + r.drawn)
    for (let i = 1; i < t.length; i++) expect(t[i - 1].points).toBeGreaterThanOrEqual(t[i].points)
    expect(JSON.parse(JSON.stringify(s))).toEqual(s)
    expect(ticker(s, NORDWIND).length).toBeGreaterThan(0)
  }, 60000)

  it('ein abgebrochenes Match startet mit demselben Zufallswert', () => {
    const s = newSeason(7)
    expect(matchSeed(s, 1, 0)).toBe(matchSeed(s, 1, 0))
    expect(matchSeed(s, 1, 0)).not.toBe(matchSeed(s, 2, 0))
  })

  it('Gedächtnis: der Gegner kennt eure Angriffe, fremde Matches zählen halb so viel', () => {
    let s = newSeason(3)
    s = playDay(s) // Spieltag 1 gegen Kraken
    const own = s.results[0].targets!
    const k = memoryFor(s, 'kraken')
    const o = memoryFor(s, 'ostwall')
    expect(k.B).toBeCloseTo(own.B * MEMORY_WEIGHT.self)
    expect(o.B).toBeCloseTo(own.B * MEMORY_WEIGHT.others)
    expect(o.B).toBeCloseTo(k.B / 2)
  })

  it('Kraken stapelt euren Lieblingsplatz im Rückspiel deutlich öfter', () => {
    const memory = { A: 0, B: 6 }
    const stackShare = (mem?: { A: number; B: number }) => {
      let stacked = 0
      let total = 0
      for (let seed = 1; seed <= 40; seed++) {
        const m = new Match({
          seed,
          teams: [NORDWIND, KRAKEN],
          planners: [rushB, aiPlanner('kraken', mem)],
          buyRules: [DEFAULT_RULES, DEFAULT_RULES],
          einstudiert: [EINST, aiEinstudiert('kraken')],
        }).playAll()
        // Nur die ersten vier Angriffe: dort zählt das Gedächtnis
        for (const r of m.rounds.filter((x) => x.tIdx === 0).slice(0, 4)) {
          total++
          if (r.plans[1].tactic === 'stack' && r.plans[1].sliders.ziel === 'B') stacked++
        }
      }
      return stacked / total
    }
    expect(stackShare(memory) - stackShare()).toBeGreaterThan(0.25)
  }, 60000)

  it('über ganze Saisons: Sturheit verliert, keine feste Taktik dominiert', () => {
    const fp = (t: AttackTactic, z: Target, tempo: 0 | 1 | 2 = 1): Planner =>
      fixedPlanner({ tactic: t, sliders: { ...SLIDERS_DEFAULT, ziel: z, tempo } }, { tactic: 'standard', sliders: SLIDERS_DEFAULT })
    const rate = (pl: Planner) => {
      let wins = 0
      let games = 0
      for (let k = 1; k <= 16; k++) {
        let s = newSeason(k)
        while (!finished(s)) {
          const day = s.day + 1
          const oppId = fixtures(day)[0].away
          const opp = teamById(oppId, NORDWIND)
          const m = new Match({
            seed: matchSeed(s, day, 0),
            teams: [NORDWIND, opp],
            planners: [pl, aiPlanner(opp.style!, memoryFor(s, oppId))],
            buyRules: [DEFAULT_RULES, DEFAULT_RULES],
            einstudiert: [EINST, aiEinstudiert(opp.style!)],
            autoTimeout: [false, true],
          }).playAll()
          games++
          if (m.winner === 0) wins++
          s = recordDay(s, NORDWIND, m)
        }
      }
      return wins / games
    }
    const stubborn = rate(fp('rush', 'B', 2))
    const rushOpen = rate(fp('rush', 'offen', 2))
    const defOpen = rate(fp('default', 'offen'))
    // Wer stur auf denselben Platz geht, wird gelesen. Keine feste Taktik ist ein Selbstläufer.
    // Mit dem Taktikbuch ist der Abstand kleiner geworden, die Richtung muss bleiben
    expect(rushOpen - stubborn).toBeGreaterThan(0.025)
    for (const r of [rushOpen, defOpen]) {
      expect(r).toBeGreaterThan(0.33)
      expect(r).toBeLessThan(0.6)
    }
  }, 120000)
})
