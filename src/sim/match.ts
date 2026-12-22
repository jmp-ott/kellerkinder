// Ein Match: bis 13 gewonnene Runden, höchstens 24, Seitenwechsel nach 12.

import { ECON, decideBuy, lossBonus } from './economy'
import { createRng, type Rng } from './rng'
import { openRound, type LiveRound, type RoundOutcome, type RoundSetup } from './round'
import { analyzeTimeout } from './timeout'
import type { BuyRules, BuyType, Equip, RoundLog, Side, SidePlan, TacticId, Team, TimeoutEffect, TimeoutNote } from './types'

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
  /** Nimmt dieses Team selbst Timeouts? (für KI-Teams) */
  autoTimeout?: [boolean, boolean]
}

export const TIMEOUTS = 2
/** So viele Runden gilt die Anweisung aus einem Timeout, danach spielt das Team wieder den Plan */
export const TIMEOUT_ROUNDS = 4
/** So stark wirkt die Stimmung nach einem Timeout, in Wertepunkten */
export const MOOD = { follow: 0.8, snub: -0.5 }

export const DEFAULT_RULES: BuyRules = { sparenUnter2000: true, forceNachPistole: true, awpNurVoll: false }

export const mix = (a: number, b: number) => {
  let h = (a ^ Math.imul(b + 0x9e3779b9, 0x85ebca6b)) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0
  return (h ^ (h >>> 15)) >>> 0
}

/** Eine vorbereitete Runde, bis close() noch nicht gewertet */
export interface OpenRound {
  number: number
  tIdx: 0 | 1
  plans: [SidePlan, SidePlan]
  buys: [BuyType, BuyType]
  equip: Record<string, Equip>
  moneyBuy: Record<string, number>
  live: LiveRound
  close(): RoundLog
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
  timeoutsLeft: [number, number] = [TIMEOUTS, TIMEOUTS]
  private override: [{ attack?: SidePlan; defense?: SidePlan }, { attack?: SidePlan; defense?: SidePlan }] = [{}, {}]
  private overrideUntil: [number, number] = [0, 0]
  private buyOverride: ['eco' | 'force' | undefined, 'eco' | 'force' | undefined] = [undefined, undefined]
  private pendingNotes: TimeoutNote[] = []
  /** Die gerade laufende Runde */
  private pending: OpenRound | null = null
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
    this.override[i] = {}
  }

  /** Timeout nehmen: wirkt ab der nächsten Runde */
  takeTimeout(i: 0 | 1, effect: TimeoutEffect, text: string) {
    if (this.timeoutsLeft[i] <= 0 || this.finished) return false
    this.timeoutsLeft[i]--
    if (effect.attack || effect.defense) this.overrideUntil[i] = this.nextRound + TIMEOUT_ROUNDS - 1
    if (effect.attack) this.override[i].attack = effect.attack
    if (effect.defense) this.override[i].defense = effect.defense
    this.buyOverride[i] = effect.buy
    if (effect.follow) this.form[effect.follow] = (this.form[effect.follow] ?? 0) + MOOD.follow
    for (const id of effect.snub ?? []) this.form[id] = (this.form[id] ?? 0) + MOOD.snub
    this.pendingNotes.push({ team: i, text })
    return true
  }

  /** Antwort auf eine Frage des Ingame-Leaders: wirkt wie ein Timeout, kostet aber keins */
  coachCall(i: 0 | 1, effect: TimeoutEffect, text: string) {
    if (this.finished) return
    if (effect.attack || effect.defense) this.overrideUntil[i] = this.nextRound + TIMEOUT_ROUNDS - 1
    if (effect.attack) this.override[i].attack = effect.attack
    if (effect.defense) this.override[i].defense = effect.defense
    if (effect.follow) this.form[effect.follow] = (this.form[effect.follow] ?? 0) + MOOD.follow
    for (const id of effect.snub ?? []) this.form[id] = (this.form[id] ?? 0) + MOOD.snub
    this.pendingNotes.push({ team: i, text })
  }

  /** Der Plan, den Team i in der nächsten Runde spielen würde */
  nextPlan(i: 0 | 1): SidePlan {
    const number = this.nextRound
    const tIdx = this.tIdxFor(number)
    const o = number <= this.overrideUntil[i] ? (i === tIdx ? this.override[i].attack : this.override[i].defense) : undefined
    if (o && !(number === HALF + 1)) return o
    return this.planners[i]({
      round: number,
      side: i === tIdx ? 'T' : 'CT',
      self: i,
      score: [...this.score] as [number, number],
      history: this.rounds,
      rng: createRng(mix(this.cfg.seed, number * 31 + i)),
    })
  }

  /** Hebt einen Stack aus dem Timeout auf, wenn der Gegner in der letzten Runde woanders kam */
  private iglReads(i: 0 | 1) {
    const last = this.rounds[this.rounds.length - 1]
    if (!last || this.nextRound > this.overrideUntil[i]) return
    const stack = last.events.find((e) => e.type === 'stack')
    const site = stack && stack.type === 'stack' ? stack.site : null
    if (last.tIdx !== i && this.override[i].defense?.tactic === 'stack' && site && site !== last.tTarget) {
      // Euer Stack stand, aber der Gegner kam woanders
      this.override[i].defense = undefined
    }
  }

  /** Verlorene Runden in Folge */
  streak(i: 0 | 1): number {
    return this.lossStreak[i]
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

  /** Rechnet die nächste Runde komplett durch */
  playRound(): RoundLog {
    const o = this.openRound()
    while (!o.live.done) o.live.step()
    return o.close()
  }

  /** Die nächste Runde vorbereiten: Pläne und Einkauf stehen, gespielt wird Schritt für Schritt */
  openRound(): OpenRound {
    if (this.pending) throw new Error('Es läuft schon eine Runde')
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
      // Timeout-Pläne gelten nur bis zur Halbzeit
      this.override = [{}, {}]
    }

    // Der Ingame-Leader liest mit: Läuft die Anweisung aus dem Timeout ins Leere, kehrt das Team zum Plan zurück
    for (const i of [0, 1] as const) this.iglReads(i)

    // KI-Teams nehmen nach vier verlorenen Runden in Folge ein Timeout
    for (const i of [0, 1] as const)
      if (this.cfg.autoTimeout?.[i] && this.lossStreak[i] >= 4 && this.timeoutsLeft[i] === TIMEOUTS) {
        const sit = analyzeTimeout(this, i)
        const pick = sit.options[0]
        this.takeTimeout(i, pick.effect, `${this.cfg.teams[i].name.split(' ')[0]} nimmt ein Timeout`)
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
    for (const i of [0, 1] as const) {
      const o = number <= this.overrideUntil[i] ? (i === tIdx ? this.override[i].attack : this.override[i].defense) : undefined
      if (o) plans[i] = o
    }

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
        override: this.buyOverride[i],
      })
      this.buyOverride[i] = undefined
      buys.push(b.type)
      for (const p of team.players) {
        equip[p.id] = b.equip[p.id]
        this.money[p.id] -= b.spent[p.id]
      }
    }

    const moneyBuy = { ...this.money }
    const live = openRound({
      rng,
      tIdx,
      teams: [0, 1].map((i) => ({
        team: this.cfg.teams[i],
        plan: plans[i],
        equip,
        form: this.form,
        einstudiert: plans[i].setup?.einst ?? this.cfg.einstudiert[i][plans[i].tactic] ?? 50,
      })) as RoundSetup['teams'],
    })
    const open: OpenRound = {
      number,
      tIdx,
      plans,
      buys: buys as [BuyType, BuyType],
      equip,
      moneyBuy,
      live,
      close: () => {
        if (this.pending !== open) throw new Error('Runde ist schon abgeschlossen')
        this.pending = null
        return finish(live.outcome())
      },
    }
    const finish = (out: RoundOutcome): RoundLog => {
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
        timeouts: this.pendingNotes.length ? this.pendingNotes : undefined,
        duration: out.duration,
      }
      this.pendingNotes = []
      this.rounds.push(log)
      return log
    }
    this.pending = open
    return open
  }

  playAll(): this {
    // Eine angefangene Runde läuft nach Plan zu Ende
    if (this.pending) {
      const o = this.pending
      o.live.release()
      while (!o.live.done) o.live.step()
      o.close()
    }
    while (!this.finished) this.playRound()
    return this
  }
}

export function simulateMatch(cfg: MatchConfig): Match {
  return new Match(cfg).playAll()
}
