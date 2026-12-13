// Ein Match: bis 13 gewonnene Runden, höchstens 24, Seitenwechsel nach 12.

import { ECON, decideBuy, lossBonus } from './economy'
import { createRng, type Rng } from './rng'
import { simulateRound } from './round'
import type { BuyRules, BuyType, Equip, RoundLog, Side, SidePlan, TacticId, Team } from './types'

export const WIN_ROUNDS = 13
export const MAX_ROUNDS = 24
export const HALF = 12

export interface PlanContext {
  round: number
  side: Side
  /** Index dieses Teams im Match (0 oder 1) */
  self: 0 | 1
  score: [number, number]
  history: RoundLog[]
  rng: Rng
}

export type Planner = (ctx: PlanContext) => SidePlan

export interface MatchConfig {
  seed: number
  teams: [Team, Team]
  planners: [Planner, Planner]
  buyRules: [BuyRules, BuyRules]
  einstudiert: [Partial<Record<TacticId, number>>, Partial<Record<TacticId, number>>]
}

export const DEFAULT_RULES: BuyRules = { sparenUnter2000: true, forceNachPistole: true, awpNurVoll: false }

const mix = (a: number, b: number) => {
  let h = (a ^ Math.imul(b + 0x9e3779b9, 0x85ebca6b)) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0
  return (h ^ (h >>> 15)) >>> 0
}

export class Match {
  readonly cfg: MatchConfig
  planners: [Planner, Planner]
  score: [number, number] = [0, 0]
  money: Record<string, number> = {}
  rounds: RoundLog[] = []
  form: Record<string, number> = {}
  private kept: Record<string, Equip | undefined> = {}
  private lossStreak: [number, number] = [0, 0]
  private lostPistol: [boolean, boolean] = [false, false]
  /** Welches Team in der ersten Hälfte angreift */
  readonly firstT: 0 | 1

  constructor(cfg: MatchConfig) {
    this.cfg = cfg
    this.planners = [...cfg.planners]
    const rng = createRng(mix(cfg.seed, 0xf0))
    this.firstT = rng.chance(0.5) ? 0 : 1
    for (const team of cfg.teams)
      for (const p of team.players) {
        // Konstanz bestimmt, wie stark die Tagesform schwankt
        const spread = (21 - p.attrs.konstanz) / 11
        this.form[p.id] = (rng.next() + rng.next() + rng.next() - 1.5) * spread
        this.money[p.id] = ECON.start
      }
  }

  /** Taktik und Kaufregeln eines Teams ändern, etwa zur Halbzeit */
  setPlan(i: 0 | 1, planner: Planner, rules: BuyRules) {
    this.planners[i] = planner
    this.cfg.buyRules[i] = rules
  }

  get finished(): boolean {
    return this.score[0] >= WIN_ROUNDS || this.score[1] >= WIN_ROUNDS || this.rounds.length >= MAX_ROUNDS
  }

  /** 0 oder 1 für den Sieger, null bei 12:12 */
  get winner(): 0 | 1 | null {
    if (this.score[0] > this.score[1]) return 0
    if (this.score[1] > this.score[0]) return 1
    return null
  }

  get nextRound(): number {
    return this.rounds.length + 1
  }

  tIdxFor(round: number): 0 | 1 {
    return round <= HALF ? this.firstT : ((1 - this.firstT) as 0 | 1)
  }

  playRound(): RoundLog {
    if (this.finished) throw new Error('Match ist vorbei')
    const number = this.nextRound
    const rng = createRng(mix(this.cfg.seed, number))
    const tIdx = this.tIdxFor(number)
    const roundInHalf = number > HALF ? number - HALF : number

    if (number === HALF + 1) {
      // Seitenwechsel: Geld und Ausrüstung von vorn
      for (const team of this.cfg.teams) for (const p of team.players) this.money[p.id] = ECON.start
      this.kept = {}
      this.lossStreak = [0, 0]
      this.lostPistol = [false, false]
    }

    const plans = ([0, 1] as const).map((i) =>
      this.planners[i]({
        round: number,
        side: i === tIdx ? 'T' : 'CT',
        self: i,
        score: [...this.score] as [number, number],
        history: this.rounds,
        rng: createRng(mix(this.cfg.seed, number * 31 + i)),
      }),
    ) as [SidePlan, SidePlan]

    const moneyBefore = { ...this.money }
    const equip: Record<string, Equip> = {}
    const buys: BuyType[] = []
    for (const i of [0, 1] as const) {
      const team = this.cfg.teams[i]
      const b = decideBuy({
        players: team.players,
        money: this.money,
        kept: this.kept,
        rules: this.cfg.buyRules[i],
        roundInHalf,
        lostPistol: this.lostPistol[i],
        lossStreak: this.lossStreak[i],
        granaten: plans[i].sliders.granaten,
      })
      buys.push(b.type)
      for (const p of team.players) {
        equip[p.id] = b.equip[p.id]
        this.money[p.id] -= b.spent[p.id]
      }
    }

    const moneyBuy = { ...this.money }
    const out = simulateRound({
      rng,
      tIdx,
      teams: [0, 1].map((i) => ({
        team: this.cfg.teams[i],
        plan: plans[i],
        equip,
        form: this.form,
        einstudiert: this.cfg.einstudiert[i][plans[i].tactic] ?? 50,
      })) as Parameters<typeof simulateRound>[0]['teams'],
    })

    // Geld verteilen
    const w = out.winner
    const l = (1 - w) as 0 | 1
    this.score[w]++
    this.lossStreak[w] = 0
    this.lossStreak[l]++
    if (roundInHalf === 1) this.lostPistol[l] = true
    for (const [id, n] of Object.entries(out.kills)) this.money[id] += n * ECON.kill
    for (const i of [0, 1] as const)
      for (const p of this.cfg.teams[i].players) {
        let gain = i === w ? (out.reason === 'explodiert' ? ECON.winBomb : ECON.win) : lossBonus(this.lossStreak[i])
        if (i === tIdx && i !== w && out.planted) gain += ECON.plantBonus
        this.money[p.id] = Math.min(ECON.max, this.money[p.id] + gain)
      }
    this.kept = {}
    for (const id of out.survivors) this.kept[id] = equip[id] === 'eco' ? undefined : equip[id]

    const log: RoundLog = {
      number,
      tIdx,
      plans,
      buys: buys as [BuyType, BuyType],
      equip,
      moneyBefore,
      moneyBuy,
      moneyAfter: { ...this.money },
      winner: w,
      reason: out.reason,
      tTarget: out.tTarget,
      planted: out.planted,
      events: out.events,
      frames: out.frames,
      score: [...this.score] as [number, number],
      duration: out.duration,
    }
    this.rounds.push(log)
    return log
  }

  playAll(): this {
    while (!this.finished) this.playRound()
    return this
  }
}

export function simulateMatch(cfg: MatchConfig): Match {
  return new Match(cfg).playAll()
}
