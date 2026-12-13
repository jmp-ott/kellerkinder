import { describe, expect, it } from 'vitest'
import { SLIDERS_DEFAULT, aiEinstudiert, aiPlanner, fixedPlanner } from './ai'
import { DEFAULT_RULES, HALF, MOOD, Match, type Planner } from './match'
import { analyzeTimeout, type SituationKind } from './timeout'
import { KRAKEN, NORDWIND } from './teams'
import type { Team } from './types'

const EINST = { rush: 90, default: 75, split: 40, fake: 20, standard: 75, stack: 60 }
const rushB = fixedPlanner(
  { tactic: 'rush', sliders: { ...SLIDERS_DEFAULT, ziel: 'B', tempo: 2 } },
  { tactic: 'standard', sliders: SLIDERS_DEFAULT },
)

function make(seed: number, opp: Team, p0: Planner, p1: Planner = aiPlanner(opp.style!), auto = false) {
  return new Match({
    seed,
    teams: [NORDWIND, opp],
    planners: [p0, p1],
    buyRules: [DEFAULT_RULES, DEFAULT_RULES],
    einstudiert: [EINST, opp.style ? aiEinstudiert(opp.style) : EINST],
    autoTimeout: [false, auto],
  })
}

/** Spielt, bis die gesuchte Lage für Nordwind in der ersten Hälfte auftaucht */
function playUntil(m: Match, kind: SituationKind, last = 9) {
  while (m.nextRound <= last) {
    m.playRound()
    if (analyzeTimeout(m, 0).kind === kind) return true
  }
  return false
}

/** Runden, die Nordwind nach dem Timeout bis zur Halbzeit gewinnt */
function afterTimeout(seed: number, opp: Team, p0: Planner, p1: Planner | undefined, kind: SituationKind, pick: string) {
  const m = make(seed, opp, p0, p1)
  if (!playUntil(m, kind)) return null
  const from = m.rounds.length
  const opt = analyzeTimeout(m, 0).options.find((o) => o.id === pick)!
  m.takeTimeout(0, opt.effect, opt.note)
  while (m.nextRound <= HALF && !m.finished) m.playRound()
  // Die drei Runden direkt nach dem Timeout
  const after = m.rounds.slice(from, from + 3)
  return { won: after.filter((r) => r.winner === 0).length, total: after.length }
}

function compare(opp: Team, p0: Planner, p1: Planner | undefined, kind: SituationKind, a: string, b: string, n = 160) {
  const sum = { [a]: [0, 0], [b]: [0, 0] }
  let found = 0
  for (let seed = 1; seed <= n; seed++) {
    for (const pick of [a, b]) {
      const r = afterTimeout(seed, opp, p0, p1, kind, pick)
      if (!r) continue
      if (pick === a) found++
      sum[pick][0] += r.won
      sum[pick][1] += r.total
    }
  }
  return { found, rate: (k: string) => sum[k][0] / sum[k][1] }
}

function stuck() {
  for (let seed = 1; ; seed++) {
    const m = make(seed, KRAKEN, rushB)
    if (m.firstT === 0 && playUntil(m, 'stack')) return m
  }
}

describe('Timeout', () => {
  it('erkennt, wenn der Gegner euer Ziel stapelt, und der Platzwechsel hilft dagegen', () => {
    // Nordwind greift stur mit Rush auf B an, Kraken stellt sich darauf ein
    const firstAttack = (seed: number) => make(seed, KRAKEN, rushB).firstT === 0
    const seeds = Array.from({ length: 300 }, (_, k) => k + 1).filter(firstAttack)
    let found = 0
    const sum = { swap: [0, 0], stay: [0, 0] }
    for (const seed of seeds)
      for (const pick of ['swap', 'stay'] as const) {
        const r = afterTimeout(seed, KRAKEN, rushB, undefined, 'stack', pick)
        if (!r) continue
        if (pick === 'swap') found++
        sum[pick][0] += r.won
        sum[pick][1] += r.total
      }
    expect(found / seeds.length).toBeGreaterThan(0.6)
    const swap = sum.swap[0] / sum.swap[1]
    const stay = sum.stay[0] / sum.stay[1]
    expect(swap - stay).toBeGreaterThan(0.1)
    expect(analyzeTimeout(stuck(), 0).options[0].id).toBe('swap')
  }, 60000)

  it('erkennt, wenn der Gegner immer denselben Platz angreift, und der Stack hilft dagegen', () => {
    const alwaysA = fixedPlanner(
      { tactic: 'default', sliders: { ...SLIDERS_DEFAULT, ziel: 'A' } },
      { tactic: 'standard', sliders: SLIDERS_DEFAULT },
    )
    const plain = fixedPlanner({ tactic: 'default', sliders: SLIDERS_DEFAULT }, { tactic: 'standard', sliders: SLIDERS_DEFAULT })
    const res = compare(KRAKEN, plain, alwaysA, 'sameSite', 'stack', 'stay')
    expect(res.found).toBeGreaterThan(50)
    expect(res.rate('stack') - res.rate('stay')).toBeGreaterThan(0.05)
  }, 60000)

  it('Stimmung: gefolgt etwas besser, übergangen etwas schlechter', () => {
    const m = make(3, KRAKEN, rushB)
    m.playRound()
    const before = { ...m.form }
    const opt = analyzeTimeout(m, 0).options[0]
    m.takeTimeout(0, opt.effect, opt.note)
    expect(m.form[opt.effect.follow!] - before[opt.effect.follow!]).toBeCloseTo(MOOD.follow)
    for (const id of opt.effect.snub!) expect(m.form[id] - before[id]).toBeCloseTo(MOOD.snub)
    expect(Math.abs(MOOD.follow)).toBeLessThanOrEqual(1)
    // Beim Plan bleiben ändert keine Stimmung
    const stay = analyzeTimeout(m, 0).options.find((o) => o.id === 'stay')!
    const mid = { ...m.form }
    m.takeTimeout(0, stay.effect, stay.note)
    expect(m.form).toEqual(mid)
  })

  it('höchstens zwei Timeouts und der Eintrag landet in der nächsten Runde', () => {
    const m = make(5, KRAKEN, rushB)
    m.playRound()
    const stay = analyzeTimeout(m, 0).options.find((o) => o.id === 'stay')!
    expect(m.takeTimeout(0, stay.effect, 'eins')).toBe(true)
    expect(m.takeTimeout(0, stay.effect, 'zwei')).toBe(true)
    expect(m.takeTimeout(0, stay.effect, 'drei')).toBe(false)
    const r = m.playRound()
    expect(r.timeouts?.map((t) => t.text)).toEqual(['eins', 'zwei'])
  })

  it('Sparen per Timeout gilt genau eine Runde', () => {
    const m = make(7, KRAKEN, rushB)
    m.playRound()
    m.playRound()
    m.takeTimeout(0, { buy: 'eco' }, 'sparen')
    expect(m.playRound().buys[0]).toBe('eco')
  })

  it('KI-Teams nehmen nach vier Niederlagen in Folge ein Timeout, höchstens eins', () => {
    let taken = 0
    for (let seed = 1; seed <= 60; seed++) {
      const m = make(seed, KRAKEN, rushB, undefined, true).playAll()
      const notes = m.rounds.flatMap((r) => (r.timeouts ?? []).filter((t) => t.team === 1))
      expect(notes.length).toBeLessThanOrEqual(1)
      if (notes.length) {
        taken++
        const r = m.rounds.find((x) => x.timeouts?.some((t) => t.team === 1))!
        const prev = m.rounds.slice(r.number - 5, r.number - 1)
        expect(prev.every((x) => x.winner === 0)).toBe(true)
      }
    }
    expect(taken).toBeGreaterThan(5)
  }, 60000)
})
