// Eine Runde: Bewegungen und Duelle in halben Sekunden.
// Ergebnis ist ein Protokoll (Bilder und Ereignisse), das der Viewer nur abspielt.

import { LiveControl, walkPath, type Command, type Request, type Smoke } from './command'
import {
  NODES,
  RETAKE_STAGE,
  ROUTES,
  SITE_RADIUS,
  SPOTS,
  T_SIDE,
  clearLine,
  dist,
  inCover,
  nearestReachableNode,
  seeLine,
  shortestPath,
  zoneName,
  type Spot,
} from './map'
import type { Rng } from './rng'
import { ROLE_TASK, classify, fit, setupFromTactic, templateOrders, type Aufgabe, type Order } from './setup'
import type { AttackTactic, EndReason, Equip, Frame, Player, RoundEvent, Side, SidePlan, Site, Team } from './types'

export const DT = 0.5
export const ROUND_TIME = 100
export const BOMB_TIME = 40
const DEFUSE_TIME = 5
const PLANT_TIME = 3
const CONTACT = 70
/** Ab dieser Nähe zu einem Platz hören die Verteidiger die Angreifer */
const ALERT_RADIUS = 200
const BASE_SPEED = 24

/** Stellschrauben der Balance an einem Ort */
export const TUNING = {
  /** Je größer, desto mehr Zufall in jedem Duell */
  duelSpread: 3.7,
  /** Wie stark die Spielerwerte ins Duell eingehen */
  skillWeight: 0.13,
  equip: { eco: 0, pistol: 0.8, force: 2.0, full: 3, awp: 3 } as Record<Equip, number>,
  hold: 3.2,
  holdForward: 3.2,
  utility: 1.0,
  /** In geführten Angriffen fliegen echte Granaten, der Wert zählt dort nicht zusätzlich */
  ledUtility: 0,
  coordination: 0.25,
  entry: 0.3,
  /** Wie stark die Passung von Spieler und Aufgabe wirkt */
  fit: 1,
  /** Vorteil, wenn Angreifer aus zwei Richtungen auf den Platz kommen */
  zange: 1.2,
  /** Nachteil der AWP, wenn ihr Träger läuft */
  awpClose: 3,
  lurker: 0.35,
  awpLong: 0.6,
  trade: 0.8,
  resolvePerTick: 0.55,
  /** Wer im Rush rennt, trifft schlechter */
  rushRun: -0.6,
  /** Wie gut der Angreifer zu Rundenbeginn und beim späten Default die Verteidigung liest */
  readStart: 0,
  readLate: 0,
  /** Aggressive Verteidiger vorn fangen einen Rush ab ... */
  aggrVsRush: 0.4,
  /** Vorteil für Verteidiger, die zu dritt auf einem Platz halten */
  crossfire: 0.4,
  /** Vorteil beim gemeinsamen Retake aus einem Stack */
  retake: 1.2,
  /** Geblendet trifft man kaum */
  blind: 2.8,
  /** Unter Beschuss trifft man schlechter, nur in geführten Runden */
  press: 0.7,
  /** ... stehen aber gegen langsame Angriffe offen */
  aggrExposed: 0,
  /** So viel schneller rennen Verteidiger beim Rotieren */
  sprint: 1.35,
  /** So viel länger zögern die Verteidiger nach einer geglückten Täuschung */
  zweifel: 10,
  /** Tempo der Verteidiger auf dem Weg zu ihren Plätzen */
  opening: 1.35,
  /** Wer hinter niedriger Deckung steht, ist schwerer zu treffen */
  cover: 0.9,
}

export interface TeamInRound {
  team: Team
  plan: SidePlan
  equip: Record<string, Equip>
  /** Tagesform pro Spieler, etwa −2 bis +2 */
  form: Record<string, number>
  /** Wie gut die gewählte Taktik sitzt, 0 bis 100 */
  einstudiert: number
}

export interface RoundSetup {
  teams: [TeamInRound, TeamInRound]
  tIdx: 0 | 1
  rng: Rng
  /** Trockenübung: Der Angriff läuft ohne Gegner ab */
  dry?: boolean
}

export interface RoundOutcome {
  winner: 0 | 1
  reason: EndReason
  tTarget: Site
  planted: Site | null
  events: RoundEvent[]
  frames: Frame[]
  duration: number
  survivors: string[]
  kills: Record<string, number>
}

export interface Point {
  x: number
  y: number
  node?: string
}

export interface Agent {
  p: Player
  team: 0 | 1
  side: Side
  hp: number
  alive: boolean
  equip: Equip
  form: number
  x: number
  y: number
  node: string
  way: Point[]
  speed: number
  moving: boolean
  lastMove: number
  inContact: boolean
  busyUntil: number
  spot?: Spot
  anchor: boolean
  tradeVs?: { id: string; until: number }
  /** Weg und Aufgabe im Angriff */
  order?: Order
  jx: number
  jy: number
  /** Folgt einem Befehl des Coachs statt dem Plan */
  manual?: boolean
  /** Geblendet bis zu dieser Zeit */
  blindUntil: number
  /** Unter Druck durch Beschuss bis zu dieser Zeit */
  pressUntil: number
}

/** Eine laufende Runde: Schritt für Schritt gerechnet, der Coach kann eingreifen */
export interface LiveRound {
  readonly agents: Agent[]
  readonly events: RoundEvent[]
  readonly tIdx: 0 | 1
  readonly t: number
  readonly target: Site
  readonly planted: Site | null
  readonly plantedAt: number
  readonly bomb: Point | null
  readonly plantProgress: number
  readonly defuseProgress: number
  readonly smokes: Smoke[]
  readonly control: LiveControl | null
  readonly done: boolean
  readonly winner: 0 | 1 | null
  readonly reason: EndReason
  /** Einen Zeitschritt (DT) weiterrechnen */
  step(): void
  /** Der Coach übernimmt Team i */
  takeOver(i: 0 | 1): LiveControl
  /** Der Coach gibt ab: Der Rest läuft nach Plan */
  release(): void
  outcome(): RoundOutcome
}

export type { Command, Request }

/** Wo die Täuscher Druck machen: nah genug für Lärm, weit genug für keinen Kampf */
const FAKE_LEAD = 11
const FAKE_POINT: Record<Site, { x: number; y: number; node: string }> = {
  A: { x: 60, y: 256, node: 'TK' },
  B: { x: 432, y: 575, node: 'BE' },
}

const other = (s: Site): Site => (s === 'A' ? 'B' : 'A')
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Welche Rolle in der Verteidigung wo steht */
export function defenseSpots(stack: Site | null, aggressivitaet: number): Record<string, string> {
  const byRole: Record<string, string> =
    stack === 'A'
      ? { entry: 'A1', igl: 'A2', support: 'A3', awp: 'MID', lurker: 'B1' }
      : stack === 'B'
        ? { support: 'B1', lurker: 'B2', entry: 'B3', awp: 'MID', igl: 'A1' }
        : { entry: 'A1', igl: 'A2', awp: 'MID', support: 'B1', lurker: 'B2' }
  if (aggressivitaet === 2) for (const [r, k] of Object.entries(byRole)) if (k === 'A1' || k === 'B1' || k === 'MID') byRole[r] = `${k}x`
  return byRole
}

export function simulateRound(setup: RoundSetup): RoundOutcome {
  const live = openRound(setup)
  while (!live.done) live.step()
  return live.outcome()
}

export function openRound(setup: RoundSetup): LiveRound {
  const { rng, tIdx } = setup
  const cIdx = (1 - tIdx) as 0 | 1
  const tSet = setup.teams[tIdx]
  const cSet = setup.teams[cIdx]
  const events: RoundEvent[] = []
  const frames: Frame[] = []
  const kills: Record<string, number> = {}

  // ---------- Spieler aufstellen ----------
  const agents: Agent[] = []
  for (const idx of [0, 1] as const) {
    const set = setup.teams[idx]
    const side: Side = idx === tIdx ? 'T' : 'CT'
    const start = NODES[side === 'T' ? 'TS' : 'CT']
    set.team.players.forEach((p, i) => {
      const jx = rng.range(-7, 7)
      const jy = rng.range(-7, 7)
      agents.push({
        p,
        team: idx,
        side,
        hp: 100,
        alive: true,
        equip: set.equip[p.id] ?? 'pistol',
        form: set.form[p.id] ?? 0,
        x: start.x + (i - 2) * 6 + jx * 0.4,
        y: start.y + jy * 0.4,
        node: start.id,
        way: [],
        speed: BASE_SPEED * rng.range(0.95, 1.05),
        moving: false,
        lastMove: -9,
        inContact: false,
        busyUntil: 0,
        anchor: false,
        jx,
        jy,
        blindUntil: -1,
        pressUntil: -1,
      })
    })
  }
  let control: LiveControl | null = null
  /** Führt der Coach diesen Spieler gerade selbst? */
  const led = (a: Agent) => !!control && a.team === control.team && !!a.manual
  const ts = agents.filter((a) => a.side === 'T')
  const cts = agents.filter((a) => a.side === 'CT')
  if (setup.dry) for (const c of cts) c.alive = false
  const byRole = (list: Agent[], role: string) => list.find((a) => a.p.role === role) ?? list[0]
  const avg = (list: Agent[], key: keyof Player['attrs']) => list.reduce((s, a) => s + a.p.attrs[key], 0) / Math.max(1, list.length)

  /** Bereiche mit etwas Streuung, aber nie durch eine Ecke */
  const legs = (a: Agent, nodes: string[]): Point[] => {
    let from: Point = a
    return nodes.map((n) => {
      const c = NODES[n]
      const next = [1, 0.5, 0].map((k) => ({ x: c.x + a.jx * k, y: c.y + a.jy * k, node: n })).find((p) => clearLine(from.x, from.y, p.x, p.y)) ?? {
        x: c.x,
        y: c.y,
        node: n,
      }
      from = next
      return next
    })
  }
  const routeTo = (a: Agent, to: string, final?: Point) => {
    const start = nearestReachableNode(a.x, a.y)
    const path = shortestPath(start, to, a.side === 'CT' ? T_SIDE : undefined)
    // Liegt der Start nicht auf dem Weg zurück, direkt zum Startpunkt laufen
    if (path.length < 2 || dist(a.x, a.y, NODES[start].x, NODES[start].y) > 12) path.unshift('')
    path.shift()
    a.way = legs(a, path)
    if (final) a.way.push(final)
  }
  const followRoute = (a: Agent, nodes: string[]) => {
    const from = nodes.indexOf(a.node)
    a.way = legs(a, nodes.slice(from + 1))
  }

  // ---------- Verteidigung ----------
  const cPlan = cSet.plan
  const cAggr = cPlan.sliders.aggressivitaet
  const stackSite: Site | null = cPlan.tactic !== 'stack' ? null : cPlan.sliders.ziel === 'offen' ? (rng.chance(0.5) ? 'A' : 'B') : cPlan.sliders.ziel
  const spotsByRole = defenseSpots(stackSite, cAggr)
  for (const a of cts) {
    const spot = SPOTS[spotsByRole[a.p.role] ?? 'MID']
    a.spot = spot
    routeTo(a, spot.node, { x: spot.x + a.jx * 0.5, y: spot.y + a.jy * 0.5 })
  }
  // Der erste Spieler auf jedem Platz bleibt auch bei Rotationen stehen
  for (const s of ['A', 'B'] as Site[]) {
    const first = cts.find((a) => a.spot?.site === s)
    if (first) first.anchor = true
  }
  if (stackSite) events.push({ t: 12, type: 'stack', team: cIdx, site: stackSite, count: 3 })

  // ---------- Angriff ----------
  const tPlan = tSet.plan
  const own = tPlan.setup
  const tactic: AttackTactic = own
    ? classify(own)
    : (['rush', 'default', 'split', 'fake'] as const).includes(tPlan.tactic as AttackTactic)
      ? (tPlan.tactic as AttackTactic)
      : 'default'
  const tempo = tPlan.sliders.tempo
  const igl = byRole(ts, 'igl')
  // Zu Rundenbeginn weiß der Angreifer wenig: ein Rush liest gar nicht, sonst nur grobe Infos aus der Mitte
  const iglRead = tactic === 'rush' ? 0 : TUNING.readStart + igl.p.attrs.spielverstaendnis / 100

  const ctNear = (s: Site) => cts.filter((a) => a.alive && a.spot?.site === s).length
  const readTarget = (q: number): Site => {
    const nA = ctNear('A')
    const nB = ctNear('B')
    if (nA !== nB && rng.chance(q)) return nA < nB ? 'A' : 'B'
    return rng.chance(0.5) ? 'A' : 'B'
  }

  let target: Site = tPlan.sliders.ziel === 'offen' ? readTarget(iglRead) : tPlan.sliders.ziel
  // Jeder Angreifer bekommt Weg und Aufgabe: aus dem Taktikbuch oder aus der Vorlage seiner Rolle
  const book =
    own ??
    setupFromTactic(
      tactic,
      target,
      ts.map((a) => a.p),
    )
  const byTemplate = templateOrders(tactic, target)
  for (const a of ts) a.order = book.orders[a.p.id] ?? byTemplate[a.p.role]
  const speedF = [0.85, 1, 1.15][tempo] * (tactic === 'rush' ? 1.12 : 1)
  for (const a of ts) a.speed *= speedF
  const execBase = { rush: 0, split: 16, fake: 24, default: 32 }[tactic]
  const execTime = execBase * [1.5, 1, 0.6][tempo]
  // Schlecht einstudiert: Die Spieler kommen nicht gleichzeitig an
  const stagger = (100 - tSet.einstudiert) / 100
  const delays = new Map<Agent, number>(ts.map((a) => [a, rng.range(0, stagger * 5)]))

  const stage = (a: Agent, route: string) => {
    const r = ROUTES[route]
    followRoute(a, r.path.slice(0, r.path.indexOf(r.stage) + 1))
  }
  let fakeActive = false
  let fakeSite: Site = other(target)
  const noisy = ts.filter((a) => a.order!.aufgabe === 'laerm')
  if (!book.sofort) for (const a of ts) stage(a, a.order!.weg)

  const sitePoint = (s: Site, a: Agent): Point => ({ x: NODES[s].x + a.jx * 1.4, y: NODES[s].y + a.jy * 1.4 })
  const goSite = (a: Agent, s: Site) => routeTo(a, s, sitePoint(s, a))

  // Zeitplan der Runde
  type Job = { t: number; run: () => void }
  const jobs: Job[] = []
  const at = (t: number, run: () => void) => jobs.push({ t, run })
  // Wer später losgeht: Lurker kommen spät von der Seite, wer eine Linie hält, rückt nach, die Täuscher zuletzt
  const LATE: Record<Aufgabe, number> = { erster: 0, nach: 0.6, lurk: 6, linie: 3, laerm: 1 }

  if (book.sofort) {
    for (const a of ts) {
      const o = a.order!
      const start = delays.get(a)! * 0.4 + (o.aufgabe === 'erster' ? 0 : 0.5) + (o.aufgabe === 'lurk' ? 4 : 0)
      at(start, () => !led(a) && followRoute(a, ROUTES[`${target}_${o.weg.slice(2)}`].path))
    }
    at(2, () => events.push({ t: 2, type: 'execute', team: tIdx, tactic, site: target }))
  } else {
    if (noisy.length) {
      at(execTime - FAKE_LEAD, () => {
        fakeSite = other(target)
        events.push({ t: execTime - FAKE_LEAD, type: 'fake', team: tIdx, site: fakeSite })
        fakeActive = true
        // Die Täuscher machen Lärm vor dem Platz, ohne hineinzulaufen
        const f = FAKE_POINT[fakeSite]
        for (const a of noisy) if (a.alive && !led(a)) routeTo(a, f.node, { x: f.x + a.jx, y: f.y + a.jy })
      })
    }
    at(execTime, () => {
      if (tactic === 'default' && tPlan.sliders.ziel === 'offen') target = readTarget(TUNING.readLate + igl.p.attrs.spielverstaendnis / 40)
      events.push({ t: execTime, type: 'execute', team: tIdx, tactic, site: target })
      for (const a of ts) {
        if (!a.alive) continue
        at(execTime + delays.get(a)! + LATE[a.order!.aufgabe], () => a.alive && !planted && !led(a) && goSite(a, target))
      }
    })
  }

  // ---------- Hilfen für Duelle ----------
  const tGran = tPlan.sliders.granaten
  const cGran = cPlan.sliders.granaten
  const tAggr = tPlan.sliders.aggressivitaet
  const coord = (set: TeamInRound, team: Agent[], scale: number) => {
    const lead = team.find((a) => a.p.role === 'igl' && a.alive)
    const f = lead ? lead.p.attrs.fuehrung : 8
    return ((set.einstudiert - 50) / 50) * TUNING.coordination * scale * (0.6 + (0.4 * f) / 20)
  }
  const firstDuel = [true, true]
  /** Wer in den letzten anderthalb Sekunden gelaufen ist, gilt im Duell als der Laufende */
  const moving = (a: Agent, t: number) => t - a.lastMove <= 1.5

  const skill = (a: Agent, o: Agent, t: number, d: number): number => {
    const at_ = a.p.attrs
    let s = TUNING.skillWeight * (0.45 * at_.aim + 0.35 * at_.reaktion + 0.2 * at_.positionierung + a.form)
    s += TUNING.equip[a.equip]
    s -= ((100 - a.hp) / 100) * 1.5
    if (t < a.busyUntil) s -= 0.8
    if (t < a.blindUntil) s -= TUNING.blind
    if (t < a.pressUntil) s -= TUNING.press
    if (!moving(a, t) && inCover(a.x, a.y, o.x, o.y)) s += TUNING.cover
    // Wer steht und wartet, hat den Vorteil gegen den, der läuft
    // Wer angreift, muss um die Ecke: vor dem Legen die Angreifer, danach die Verteidiger
    const oPushes = moving(o, t) || (planted ? o.side === 'CT' : o.side === 'T')
    if (!moving(a, t) && oPushes) {
      let hold = a.spot && a.side === 'CT' && a.spot === SPOTS[`${a.spot.site === 'mid' ? 'MID' : a.spot.site + '1'}x`] ? TUNING.holdForward : TUNING.hold
      if (a.side === 'CT' && t >= execTime) {
        const util = avg(
          ts.filter((x) => x.alive),
          'utility',
        )
        // Beim Rush bleibt keine Zeit für Granaten. Führst du den Angriff, zählen dafür die echten Granaten auf der Karte
        const abstract = control?.team === tIdx ? TUNING.ledUtility : 1
        hold -= abstract * [0.4, 1, 1.5][tGran] * (util / 14) * TUNING.utility * (tactic === 'rush' ? 0.4 : 1)
      }
      if (a.side === 'CT') hold += (cGran - 1) * 0.25 * (avg(cts, 'utility') / 14)
      if (a.side === 'T' && planted) {
        const util = avg(
          cts.filter((x) => x.alive),
          'utility',
        )
        hold -= [0.4, 1, 1.5][cGran] * (util / 14) * TUNING.utility
      }
      s += Math.max(0, hold)
    }
    if (a.side === 'T') {
      if (t >= execTime) s += coord(tSet, ts, 1)
      if (moving(a, t)) s += (tAggr - 1) * 0.15 - (tactic === 'rush' ? TUNING.rushRun : 0)
    } else {
      s += coord(cSet, cts, 0.8)
      // Kreuzfeuer: Drei auf einem Platz decken sich gegenseitig, solange wirklich drei dort stehen
      if (stackSite && !planted && a.spot?.site === stackSite && !moving(a, t) && cts.filter((c) => c.alive && c.spot?.site === stackSite).length >= 3)
        s += TUNING.crossfire
      // Abgesprochener Retake: Wer gestapelt hat, holt den anderen Platz gemeinsam zurück
      if (stackSite && planted && planted !== stackSite) s += TUNING.retake
      const forward = !!a.spot && a.spot === SPOTS[`${a.spot.site === 'mid' ? 'MID' : a.spot.site + '1'}x`]
      if (cAggr === 2 && forward) s += tactic === 'rush' ? (moving(o, t) ? TUNING.aggrVsRush : 0) : -TUNING.aggrExposed
    }
    if (a.side === 'T' && a.order) {
      // Wer besser zu seiner Aufgabe passt als zur üblichen Aufgabe seiner Rolle, spielt besser, und umgekehrt
      s += TUNING.fit * (fit(a.p, a.order.aufgabe) - fit(a.p, ROLE_TASK[a.p.role]))
      if (a.order.aufgabe === 'erster' && firstDuel[a.team]) s += TUNING.entry
      // Zange: Kommen Angreifer aus zwei Richtungen auf den Platz, können die Verteidiger nicht beide halten
      if (!planted && dist(a.x, a.y, NODES[target].x, NODES[target].y) < SITE_RADIUS * 2.5) {
        const dirs = new Set(
          ts
            .filter((x) => x.alive && x.order!.weg[0] === target && dist(x.x, x.y, NODES[target].x, NODES[target].y) < SITE_RADIUS * 3)
            .map((x) => x.order!.weg.slice(2)),
        )
        if (dirs.size >= 2) s += TUNING.zange
      }
      if (a.order.aufgabe === 'lurk' && o.side === 'CT' && moving(o, t)) s += TUNING.lurker
    }
    if (a.equip === 'awp') s += d > 45 && !moving(a, t) ? TUNING.awpLong : moving(a, t) ? -TUNING.awpClose : -0.4
    if (a.tradeVs && a.tradeVs.id === o.p.id && t < a.tradeVs.until) s += TUNING.trade + (at_.teamplay - 10) / 16
    const mates = agents.filter((x) => x.alive && x.team === a.team).length
    const foes = agents.filter((x) => x.alive && x.team !== a.team).length
    if (mates === 1 && foes >= 2) s += (at_.nerven - 10) / 8
    return s
  }

  // ---------- Rotation der Verteidiger ----------
  const alerted = new Set<Site>()
  /** Wer auf Lärm hereingefallen ist, glaubt die nächste Meldung nicht sofort */
  let zweifel = 0
  const alert = (s: Site, t: number) => {
    if (alerted.has(s) || planted) return
    alerted.add(s)
    const komm = avg(cts, 'kommunikation')
    const sv = avg(cts, 'spielverstaendnis')
    const delay = 2.5 + (20 - komm) / 5 + rng.range(0, 2) + zweifel
    const rotate = () => {
      if (planted) return
      let fooled = false
      let seen = ts.filter((a) => a.alive && dist(a.x, a.y, NODES[s].x, NODES[s].y) < 175).length
      if (seen === 0) return
      // Eine gute Täuschung mit viel Granaten klingt wie der ganze Angriff
      if (fakeActive && s === fakeSite) {
        const sell = 0.7 + avg(ts, 'utility') / 40 + [-0.1, 0, 0.1][tGran] + (tSet.einstudiert - 50) / 200 - (sv - 10) / 40
        if (rng.chance(clamp(sell, 0.1, 0.95))) {
          seen = 3
          fooled = true
          zweifel = TUNING.zweifel
        }
      }
      let count = 0
      for (const c of cts) {
        if (!c.alive || c.inContact || c.spot?.site === s || led(c)) continue
        const isMid = c.spot?.site === 'mid'
        let go: boolean
        if (seen >= 3) go = isMid || !c.anchor
        else go = (isMid && seen >= 2) || (!c.anchor && rng.chance(clamp(0.6 - sv / 40, 0.1, 0.6)))
        // Auf eine Täuschung fallen höchstens zwei herein
        if (!go || (fooled && count >= 2)) continue
        c.spot = { ...SPOTS[`${s}1`], site: s }
        goSite(c, s)
        count++
      }
      if (count) events.push({ t: t + delay, type: 'rotate', team: cIdx, site: s, count })
    }
    at(t + delay, () => {
      // Führst du die Verteidigung, fragt dein Team vor dem Rotieren
      if (control?.team === cIdx && !planted) control.askRotate(s, rotate)
      else rotate()
    })
  }

  // ---------- Ablauf ----------
  let t = 0
  let planted: Site | null = null
  let bomb: Point | null = null
  let plantProgress = 0
  let defuseProgress = 0
  let plantedAt = 0
  let retakeGo = false
  let winner: 0 | 1 | null = null
  let reason: EndReason = 'zeit'

  const record = () => {
    frames.push({
      t,
      p: agents.map((a) => [Math.round(a.x), Math.round(a.y), a.alive ? Math.max(1, Math.round(a.hp)) : 0]),
      ...(bomb ? { bomb: [Math.round(bomb.x), Math.round(bomb.y)] as [number, number] } : {}),
    })
  }
  record()

  const kill = (w: Agent, l: Agent) => {
    l.alive = false
    l.hp = 0
    const trade = !!(w.tradeVs && w.tradeVs.id === l.p.id && t < w.tradeVs.until)
    events.push({ t, type: 'kill', killer: w.p.id, victim: l.p.id, weapon: w.equip, trade, zone: zoneName(l.x, l.y) })
    kills[w.p.id] = (kills[w.p.id] ?? 0) + 1
    firstDuel[w.team] = false
    firstDuel[l.team] = false
    for (const m of agents) if (m.alive && m.team === l.team && dist(m.x, m.y, l.x, l.y) < 95) m.tradeVs = { id: w.p.id, until: t + 3 }
    w.busyUntil = t + 0.8
    if (rng.chance(0.6)) w.hp = Math.max(1, w.hp - rng.int(8, 75))
    if (control) for (const m of agents) if (m.alive && m.team === l.team && dist(m.x, m.y, l.x, l.y) < 60) m.pressUntil = t + 2
  }

  const step = () => {
    if (winner !== null) return
    t = Math.round((t + DT) * 10) / 10

    jobs.sort((a, b) => a.t - b.t)
    while (jobs.length && jobs[0].t <= t) jobs.shift()!.run()
    control?.tick(t)

    // Kontakte finden
    const alive = agents.filter((a) => a.alive)
    for (const a of alive) a.inContact = false
    const pairs: [Agent, Agent, number][] = []
    for (const a of alive)
      for (const b of alive)
        if (a.side === 'T' && b.side === 'CT') {
          const d = dist(a.x, a.y, b.x, b.y)
          // Duelle nur bei freier Sicht, Wände schützen
          if (d < CONTACT && seeLine(a.x, a.y, b.x, b.y) && !(control && d > 22 && control.smoked(a.x, a.y, b.x, b.y))) {
            pairs.push([a, b, d])
            a.inContact = true
            b.inContact = true
          }
        }
    pairs.sort((p, q) => p[2] - q[2])
    const used = new Set<Agent>()
    for (const [a, b, d] of pairs) {
      if (used.has(a) || used.has(b) || !a.alive || !b.alive) continue
      used.add(a)
      used.add(b)
      if (!rng.chance(TUNING.resolvePerTick)) continue
      const diff = skill(a, b, t, d) - skill(b, a, t, d)
      const pA = 1 / (1 + Math.exp(-diff / TUNING.duelSpread))
      if (rng.chance(pA)) kill(a, b)
      else kill(b, a)
      if (a.side === 'T' && !alerted.has('A') && dist(a.x, a.y, NODES.A.x, NODES.A.y) < 150) alert('A', t)
      if (a.side === 'T' && !alerted.has('B') && dist(a.x, a.y, NODES.B.x, NODES.B.y) < 150) alert('B', t)
    }

    // Bewegen
    for (const a of agents) {
      a.moving = false
      if (!a.alive || a.inContact || t < a.busyUntil || !a.way.length) continue
      // Die Verteidiger sind schneller auf ihren Plätzen als die Angreifer am Platz
      // Wer den Platz wechselt oder zurückerobert, rennt, solange kein Gegner in der Nähe ist
      const run = a.side === 'CT' && (planted || alerted.size) && !ts.some((x) => x.alive && dist(a.x, a.y, x.x, x.y) < 130)
      let step = a.speed * DT * (a.side === 'CT' && t < 18 ? TUNING.opening : run ? TUNING.sprint : 1)
      while (step > 0 && a.way.length) {
        const w = a.way[0]
        const d = dist(a.x, a.y, w.x, w.y)
        if (d <= step) {
          a.x = w.x
          a.y = w.y
          if (w.node) a.node = w.node
          a.way.shift()
          step -= d
        } else {
          a.x += ((w.x - a.x) / d) * step
          a.y += ((w.y - a.y) / d) * step
          step = 0
        }
        a.moving = true
        a.lastMove = t
      }
    }

    // Angreifer in der Nähe eines Platzes lösen die Rotation aus
    for (const s of ['A', 'B'] as Site[]) if (!alerted.has(s) && ts.some((a) => a.alive && dist(a.x, a.y, NODES[s].x, NODES[s].y) < ALERT_RADIUS)) alert(s, t)

    const tAlive = ts.filter((a) => a.alive)
    const cAlive = cts.filter((a) => a.alive)

    // Führst du den Angriff, zählt der Platz, auf dem deine Leute stehen
    if (control?.team === tIdx && !planted) {
      const on = (s: Site) => tAlive.filter((a) => dist(a.x, a.y, NODES[s].x, NODES[s].y) < SITE_RADIUS).length
      if (on('A') !== on('B')) target = on('A') > on('B') ? 'A' : 'B'
    }

    // Bombe legen
    if (!planted) {
      const site = target
      const n = NODES[site]
      const planter = tAlive.find((a) => dist(a.x, a.y, n.x, n.y) < SITE_RADIUS && !a.inContact)
      const guarded = cAlive.some((c) => dist(c.x, c.y, n.x, n.y) < 75)
      if (planter && !guarded) {
        plantProgress += DT
        if (plantProgress >= PLANT_TIME) {
          planted = site
          plantedAt = t
          bomb = { x: planter.x, y: planter.y }
          events.push({ t, type: 'plant', player: planter.p.id, site })
          // Verteidiger sammeln sich und holen den Platz gemeinsam zurück, Angreifer sichern ihn
          const st = NODES[RETAKE_STAGE[site]]
          for (const c of cAlive) {
            if (led(c)) continue
            const near = dist(c.x, c.y, n.x, n.y) < 125
            if (near) c.way = []
            else routeTo(c, st.id, { x: st.x + c.jx, y: st.y + c.jy })
          }
          retakeGo = false
          for (const a of tAlive)
            if (a !== planter && !led(a)) {
              a.way = []
              goSite(a, site)
            }
        }
      } else {
        plantProgress = Math.max(0, plantProgress - DT)
        // Hält sich noch jemand am Platz versteckt, muss ihn einer herausholen
        if (planter && guarded && t % 2 === 0) {
          const foe = cAlive.map((c) => ({ c, d: dist(c.x, c.y, n.x, n.y) })).sort((x, y) => x.d - y.d)[0].c
          const free = tAlive
            .filter((a) => !led(a) && !a.inContact && !a.way.length && dist(a.x, a.y, n.x, n.y) < SITE_RADIUS * 2)
            .sort((x, y) => dist(x.x, x.y, foe.x, foe.y) - dist(y.x, y.y, foe.x, foe.y))
          for (const a of free.slice(0, 2)) a.way = walkPath(a, { x: foe.x, y: foe.y })
        }
      }
    } else if (bomb) {
      const defuser = cAlive.find((c) => dist(c.x, c.y, bomb!.x, bomb!.y) < 24 && !c.inContact)
      const contested = tAlive.some((a) => dist(a.x, a.y, bomb!.x, bomb!.y) < 75)
      if (defuser && !contested) {
        defuseProgress += DT
        if (defuseProgress >= DEFUSE_TIME) {
          events.push({ t, type: 'defuse', player: defuser.p.id })
          winner = cIdx
          reason = 'entschaerft'
        }
      } else defuseProgress = 0
      // Losgehen, wenn alle da sind oder die Zeit knapp wird
      if (!retakeGo) {
        const st = NODES[RETAKE_STAGE[planted]]
        const ready = cAlive.every((c) => !c.way.length || dist(c.x, c.y, st.x, st.y) < 30)
        if (ready || t - plantedAt > 20) retakeGo = true
      }
      if (retakeGo) for (const c of cAlive) if (!led(c) && !c.way.length && dist(c.x, c.y, bomb.x, bomb.y) > 20) routeTo(c, planted, { x: bomb.x, y: bomb.y })
    }

    if (winner === null) {
      if (setup.dry) {
        // Fertig, wenn die Bombe liegt und alle stehen
        if ((planted && t - plantedAt >= 2 && tAlive.every((a) => !a.way.length)) || t >= ROUND_TIME) winner = tIdx
      } else if (!cAlive.length) {
        winner = tIdx
        reason = 'eliminiert'
      } else if (!tAlive.length && !planted) {
        winner = cIdx
        reason = 'eliminiert'
      } else if (planted && t - plantedAt >= BOMB_TIME) {
        events.push({ t, type: 'explode' })
        winner = tIdx
        reason = 'explodiert'
      } else if (!planted && t >= ROUND_TIME) {
        winner = cIdx
        reason = 'zeit'
      }
    }
    record()
  }

  const live: LiveRound = {
    agents,
    events,
    tIdx,
    get t() {
      return t
    },
    get target() {
      return target
    },
    get planted() {
      return planted
    },
    get plantedAt() {
      return plantedAt
    },
    get bomb() {
      return bomb
    },
    get plantProgress() {
      return plantProgress / PLANT_TIME
    },
    get defuseProgress() {
      return defuseProgress / DEFUSE_TIME
    },
    get smokes() {
      return control?.smokes ?? []
    },
    get control() {
      return control
    },
    get done() {
      return winner !== null
    },
    get winner() {
      return winner
    },
    get reason() {
      return reason
    },
    step,
    takeOver(i) {
      control ??= new LiveControl(live, i, setup.teams[i])
      return control
    },
    release() {
      if (!control) return
      const team = control.team
      control = null
      for (const a of agents) {
        if (a.team !== team || !a.alive || !a.manual) continue
        a.manual = false
        // Zurück in den Plan: Angreifer auf das Ziel, Verteidiger auf ihren Platz oder zur Bombe
        if (a.side === 'T') goSite(a, planted ?? target)
        else if (!planted && a.spot) routeTo(a, a.spot.node, { x: a.spot.x, y: a.spot.y })
      }
    },
    outcome: () => ({
      winner: winner!,
      reason,
      tTarget: target,
      planted,
      events: events.sort((a, b) => a.t - b.t),
      frames,
      duration: t,
      survivors: agents.filter((a) => a.alive).map((a) => a.p.id),
      kills,
    }),
  }
  return live
}
