import { describe, expect, it } from 'vitest'
import { SLIDERS_DEFAULT, aiEinstudiert, aiPlanner, fixedPlanner, simplePlanner } from './ai'
import { DEFAULT_RULES, simulateMatch, type Planner } from './match'
import { createRng } from './rng'
import { simulateRound } from './round'
import { KRAKEN, NORDWIND, OSTWALL, ROTFUCHS, makeTestTeam } from './teams'
import type { SidePlan, TacticId, Team } from './types'

type Einst = Partial<Record<TacticId, number>>

/** Siegquote von Team a über viele Seeds, Unentschieden zählt halb */
function winRate(a: Team, b: Team, n: number, pa: Planner = simplePlanner, pb: Planner = simplePlanner, ea: Einst = {}, eb: Einst = {}) {
  let score = 0
  let rounds = 0
  let ctWins = 0
  let ecoRounds = 0
  let ecoWins = 0
  for (let s = 1; s <= n; s++) {
    const m = simulateMatch({ seed: s * 104729, teams: [a, b], planners: [pa, pb], buyRules: [DEFAULT_RULES, DEFAULT_RULES], einstudiert: [ea, eb] })
    score += m.winner === 0 ? 1 : m.winner === null ? 0.5 : 0
    for (const r of m.rounds) {
      rounds++
      if (r.winner !== r.tIdx) ctWins++
      for (const i of [0, 1] as const)
        if (r.buys[i] === 'eco' && r.buys[1 - i] === 'full') {
          ecoRounds++
          if (r.winner === i) ecoWins++
        }
    }
  }
  return { win: score / n, avgRounds: rounds / n, ct: ctWins / rounds, eco: ecoWins / Math.max(1, ecoRounds) }
}

const SLOW = 180_000

describe('Balance', () => {
  it('gleich starke Teams gewinnen je etwa die Hälfte', () => {
    const r = winRate(makeTestTeam('a', 10), makeTestTeam('b', 10), 300)
    expect(r.win).toBeGreaterThan(0.4)
    expect(r.win).toBeLessThan(0.6)
    // Keine Seite ist übermächtig
    expect(r.ct).toBeGreaterThan(0.45)
    expect(r.ct).toBeLessThan(0.62)
    // Matches gehen meist über viele Runden
    expect(r.avgRounds).toBeGreaterThan(17)
  }, SLOW)

  it('ein deutlich besseres Team (+2 auf alle Werte) gewinnt etwa zwei von drei Matches', () => {
    const r = winRate(makeTestTeam('a', 12), makeTestTeam('b', 10), 300)
    expect(r.win).toBeGreaterThan(0.6)
    expect(r.win).toBeLessThan(0.8)
  }, SLOW)

  it('Eco-Runden gegen volle Ausrüstung gewinnt man selten, aber nicht nie', () => {
    const r = winRate(makeTestTeam('a', 10), makeTestTeam('b', 10), 150)
    expect(r.eco).toBeGreaterThan(0.03)
    expect(r.eco).toBeLessThan(0.2)
  }, SLOW)

  it('die beste Taktik rettet ein klar schwächeres Team nicht', () => {
    // Der Schwächere täuscht A an und greift B an, der Stärkere stapelt stur auf B (Täuschung passt perfekt)
    const weak = fixedPlanner({ tactic: 'fake', sliders: { ...SLIDERS_DEFAULT, ziel: 'B' } }, { tactic: 'standard', sliders: SLIDERS_DEFAULT })
    const strong = fixedPlanner({ tactic: 'default', sliders: SLIDERS_DEFAULT }, { tactic: 'stack', sliders: { ...SLIDERS_DEFAULT, ziel: 'B' } })
    const r = winRate(makeTestTeam('a', 10), makeTestTeam('b', 12), 200, weak, strong, { fake: 95 }, { stack: 30 })
    expect(r.win).toBeLessThan(0.45)
  }, SLOW)
})

describe('Taktik verschiebt die Chancen', () => {
  const a = makeTestTeam('a', 10)
  const b = makeTestTeam('b', 10)
  const full = (t: Team) => Object.fromEntries(t.players.map((p) => [p.id, 'full' as const]))
  const tRate = (att: SidePlan, def: SidePlan, einst = 70, n = 800) => {
    let w = 0
    for (let s = 1; s <= n; s++) {
      const out = simulateRound({
        rng: createRng(s),
        tIdx: 0,
        teams: [
          { team: a, plan: att, equip: full(a), form: {}, einstudiert: einst },
          { team: b, plan: def, equip: full(b), form: {}, einstudiert: 70 },
        ],
      })
      if (out.winner === 0) w++
    }
    return w / n
  }
  const att = (tactic: TacticId) => ({ tactic, sliders: { ...SLIDERS_DEFAULT, ziel: 'B' as const } })
  const stackB = { tactic: 'stack' as const, sliders: { ...SLIDERS_DEFAULT, ziel: 'B' as const } }
  const stackA = { tactic: 'stack' as const, sliders: { ...SLIDERS_DEFAULT, ziel: 'A' as const } }

  it('ein Rush in den Stack geht öfter schief als ein Rush auf den leeren Platz', () => {
    // Beim Stack stehen auf dem anderen Platz noch zwei Verteidiger, darum ist der Abstand kleiner als 20 Punkte
    expect(tRate(att('rush'), stackA) - tRate(att('rush'), stackB)).toBeGreaterThan(0.1)
  }, SLOW)

  it('gegen einen Stack ist die Täuschung besser als der Rush', () => {
    // Seit dem Taktikbuch knapper: Die Nachrücker kommen einen Moment später
    expect(tRate(att('fake'), stackB) - tRate(att('rush'), stackB)).toBeGreaterThan(0.015)
  }, SLOW)

  it('eine gut einstudierte Taktik sitzt besser, aber nur ein wenig', () => {
    const std = { tactic: 'standard' as const, sliders: SLIDERS_DEFAULT }
    const diff = tRate(att('split'), std, 95) - tRate(att('split'), std, 20)
    expect(diff).toBeGreaterThan(0.02)
    expect(diff).toBeLessThan(0.15)
  }, SLOW)
})

describe('Die vier Teams des Prototyps', () => {
  const nw: Einst = { rush: 90, default: 75, split: 40, fake: 20, standard: 75, stack: 60 }
  // Die Start-Einstellung im Spiel: Rush auf B, dazu der ruhige Default
  const rushB = fixedPlanner({ tactic: 'rush', sliders: { tempo: 2, ziel: 'B', aggressivitaet: 1, granaten: 1 } }, { tactic: 'standard', sliders: SLIDERS_DEFAULT })
  const vs = (t: Team, p: Planner) => winRate(NORDWIND, t, 150, p, aiPlanner(t.style!), nw, aiEinstudiert(t.style!)).win

  for (const [name, p] of [['Default', simplePlanner], ['Rush auf B', rushB]] as const)
    it(`mit ${name}: Ostwall ist schlagbar, Rotfuchs ist die Messlatte, Kraken liegt dazwischen`, () => {
      const o = vs(OSTWALL, p)
      const k = vs(KRAKEN, p)
      const r = vs(ROTFUCHS, p)
      expect(o).toBeGreaterThan(0.55)
      expect(r).toBeLessThan(0.42)
      expect(k).toBeGreaterThan(r)
      expect(k).toBeLessThan(o + 0.05)
    }, SLOW)
})
