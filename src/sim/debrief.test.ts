import { describe, expect, it } from 'vitest'
import { SLIDERS_DEFAULT, aiEinstudiert, aiPlanner, fixedPlanner } from './ai'
import { bestPlayer, coachQuote, findings, keyRounds, matchChance, roundChance, swings } from './debrief'
import { DEFAULT_RULES, simulateMatch } from './match'
import { GROWTH, addPractice, addTraining, withProgress } from './progress'
import { KRAKEN, NORDWIND, OSTWALL, ROTFUCHS } from './teams'
import type { Team } from './types'

const EINST = { rush: 90, default: 75, split: 40, fake: 20, standard: 75, stack: 60 }
const rushB = fixedPlanner(
  { tactic: 'rush', sliders: { ...SLIDERS_DEFAULT, ziel: 'B', tempo: 2 } },
  { tactic: 'standard', sliders: SLIDERS_DEFAULT },
)
const play = (seed: number, opp: Team = KRAKEN) =>
  simulateMatch({
    seed,
    teams: [NORDWIND, opp],
    planners: [rushB, aiPlanner(opp.style!)],
    buyRules: [DEFAULT_RULES, DEFAULT_RULES],
    einstudiert: [EINST, aiEinstudiert(opp.style!)],
    autoTimeout: [false, true],
  })

describe('Debrief', () => {
  it('Siegchance: 0:0 ist offen, 12:0 fast sicher, 12:12 ist ein Unentschieden', () => {
    expect(matchChance(0, 0)).toBeCloseTo(0.5)
    expect(matchChance(12, 0)).toBeGreaterThan(0.99)
    expect(matchChance(12, 12)).toBe(0.5)
    expect(matchChance(12, 11)).toBeCloseTo(0.75)
  })

  it('volle Ausrüstung gegen Eco ist klarer Favorit', () => {
    const r = [1, 2, 3, 4, 5].flatMap((s) => play(s).rounds).find((x) => x.buys[0] === 'full' && x.buys[1] === 'eco')!
    expect(roundChance(r)).toBeGreaterThan(0.85)
  })

  it('die Ausschläge passen zum Ergebnis und die Kipp-Runden zeigen in dieselbe Richtung', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const m = play(seed)
      const d = swings(m.rounds)
      d.forEach((x, i) => expect(Math.sign(x) || 1).toBe(m.rounds[i].winner === 0 ? 1 : -1))
      const keys = keyRounds(m.rounds, [NORDWIND, KRAKEN], m.score)
      expect(keys).toHaveLength(2)
      if (m.winner === 0) expect(keys.every((k) => k.good)).toBe(true)
      if (m.winner === 1) expect(keys.every((k) => !k.good)).toBe(true)
      for (const k of keys) {
        expect(k.tag.length).toBeGreaterThan(3)
        expect(k.text).not.toMatch(/undefined|NaN|  /)
      }
    }
  })

  it('findet zwei Erkenntnisse, jede mit Training, und die Sätze stimmen mit den Daten', () => {
    for (const opp of [KRAKEN, ROTFUCHS, OSTWALL])
      for (let seed = 1; seed <= 20; seed++) {
        const m = play(seed, opp)
        const f = findings(m.rounds, [NORDWIND, opp])
        expect(f).toHaveLength(2)
        for (const x of f) {
          expect(x.text).not.toMatch(/undefined|NaN/)
          expect(x.training.label.length).toBeGreaterThan(3)
        }
      }
  })

  it('der Kraken-Coach meldet sich, wenn sie euren sturen Angriff abfangen', () => {
    let quotes = 0
    for (let seed = 1; seed <= 40; seed++) {
      const m = play(seed)
      if (coachQuote(m.rounds, [NORDWIND, KRAKEN])) quotes++
    }
    expect(quotes).toBeGreaterThan(5)
  })

  it('bester Spieler hat die meisten Kills', () => {
    const m = play(2)
    const b = bestPlayer(m.rounds, NORDWIND)
    const kills = m.rounds.flatMap((r) => r.events).filter((e) => e.type === 'kill' && e.killer.startsWith('nordwind:'))
    const max = Math.max(...NORDWIND.players.map((p) => kills.filter((e) => e.type === 'kill' && e.killer === p.id).length))
    expect(b.kills).toBe(max)
  })
})

describe('Entwicklung', () => {
  it('Spielpraxis und Training wirken klein und haben eine Obergrenze', () => {
    let p = {}
    for (let i = 0; i < 10; i++) p = addPractice(p, NORDWIND)
    const kalle = withProgress(NORDWIND, p).players[1]
    expect(kalle.attrs.aim).toBeCloseTo(NORDWIND.players[1].attrs.aim + 10 * GROWTH.practice)
    expect(kalle.attrs.utility).toBe(NORDWIND.players[1].attrs.utility)
    for (let i = 0; i < 20; i++) p = addTraining(p, kalle.id, 'aim')
    expect(withProgress(NORDWIND, p).players[1].attrs.aim).toBe(NORDWIND.players[1].attrs.aim + GROWTH.cap)
  })

  it('eine Saison Entwicklung macht Nordwind spürbar, aber nicht viel besser', () => {
    // Zehn Matches Spielpraxis und zehnmal Training: das Maximum einer Saison
    let p = {}
    for (let i = 0; i < 10; i++) {
      p = addPractice(p, NORDWIND)
      p = addTraining(p, NORDWIND.players[i % 5].id, i % 2 ? 'aim' : 'positionierung')
    }
    const rate = (t: Team) => {
      let w = 0
      for (let seed = 1; seed <= 200; seed++) {
        const m = simulateMatch({
          seed,
          teams: [t, ROTFUCHS],
          planners: [rushB, aiPlanner('rotfuchs')],
          buyRules: [DEFAULT_RULES, DEFAULT_RULES],
          einstudiert: [EINST, aiEinstudiert('rotfuchs')],
        })
        w += m.winner === 0 ? 1 : m.winner === null ? 0.5 : 0
      }
      return w / 200
    }
    const gain = rate(withProgress(NORDWIND, p)) - rate(NORDWIND)
    expect(gain).toBeGreaterThan(0.01)
    expect(gain).toBeLessThan(0.1)
  }, 60000)
})
