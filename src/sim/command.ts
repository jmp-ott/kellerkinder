// Der Coach führt: Befehle, Sicht, Rauch, Blend und Anfragen in einer laufenden Runde.
// Reine Simulation, zeichnet nichts.

import { NADE_POINT, NODES, SITE_RADIUS, SPOTS, clearLine, dist, isFloor, nearestReachableNode, reachable, seeLine, shortestPath, zoneName } from './map'
import type { AttackSetup } from './setup'
import type { Agent, LiveRound, Point, TeamInRound } from './round'
import type { Equip, Site } from './types'

/** Wie weit ein Spieler nach vorn sieht */
export const VIEW_RANGE = 185
/** Rundum bemerkt er nur, was nah ist */
export const NEAR_RANGE = 74
/** Halber Öffnungswinkel des Sichtkegels */
export const VIEW_ANGLE = 0.95
/** Schritte hört man auch durch Wände */
export const HEAR_RANGE = 120
export const SMOKE_RADIUS = 24
export const SMOKE_TIME = 16
export const FLASH_RADIUS = 72
export const FLASH_TIME = 3.5
export const THROW_RANGE = 175
/** So lange bleibt die letzte bekannte Position stehen */
export const GHOST_TIME = 7
const REQUEST_TIME = 9
const REQUEST_GAP = 5

export interface Smoke {
  x: number
  y: number
  from: number
  until: number
}

export interface Flash {
  x: number
  y: number
  t: number
}

export interface Throw {
  kind: 'rauch' | 'blend'
  from: Point
  to: Point
  start: number
  land: number
}

export interface Command {
  id: string
  to: Point
  /** Ab wann er losläuft: Wer schlecht kommuniziert, reagiert später */
  at: number
}

export interface Ghost {
  x: number
  y: number
  t: number
}

export interface Request {
  id: number
  kind: 'rauch' | 'blend' | 'rotation'
  /** Wer fragt */
  by: string
  text: string
  yes: string
  no: string
  until: number
  /** Wo es passieren soll, für die Markierung auf der Karte */
  at: Point
}

/** Verzögerung zwischen Befehl und Bewegung in Sekunden */
export const reaction = (a: Agent) => 0.3 + Math.max(0, 20 - a.p.attrs.kommunikation) * 0.13

const smokeLine = (s: Smoke, x1: number, y1: number, x2: number, y2: number) => {
  const dx = x2 - x1
  const dy = y2 - y1
  const len2 = dx * dx + dy * dy || 1
  const k = Math.max(0, Math.min(1, ((s.x - x1) * dx + (s.y - y1) * dy) / len2))
  return dist(x1 + dx * k, y1 + dy * k, s.x, s.y) < SMOKE_RADIUS - 3
}

/** Nächster begehbarer Punkt mit etwas Abstand zur Wand */
export function snapToFloor(x: number, y: number): Point {
  const ok = (px: number, py: number) => isFloor(px, py, 7) && reachable(px, py)
  if (ok(x, y)) return { x, y }
  for (let r = 4; r < 120; r += 4)
    for (let k = 0; k < 24; k++) {
      const px = x + Math.cos((k / 24) * Math.PI * 2) * r
      const py = y + Math.sin((k / 24) * Math.PI * 2) * r
      if (ok(px, py)) return { x: px, y: py }
    }
  return { x: NODES.M.x, y: NODES.M.y }
}

/** Kurzer Weg ohne unnötige Ecken */
export function walkPath(from: Point, to: Point): Point[] {
  if (clearLine(from.x, from.y, to.x, to.y, 5)) return [to]
  const nodes = shortestPath(nearestReachableNode(from.x, from.y), nearestReachableNode(to.x, to.y))
  const pts: Point[] = [...nodes.map((n) => ({ x: NODES[n].x, y: NODES[n].y, node: n })), to]
  const out: Point[] = []
  let cur = from
  let i = 0
  while (i < pts.length) {
    // So weit wie möglich geradeaus
    let j = i
    for (let k = pts.length - 1; k > i; k--)
      if (clearLine(cur.x, cur.y, pts[k].x, pts[k].y, 5)) {
        j = k
        break
      }
    out.push(pts[j])
    cur = pts[j]
    i = j + 1
  }
  return out
}

/** Vorrat an Rauch und Blend je nach Ausrüstung */
function supply(set: TeamInRound): { rauch: number; blend: number } {
  const worth: Record<Equip, number> = { eco: 0, pistol: 0.2, force: 0.5, full: 1, awp: 0.7 }
  const sum = set.team.players.reduce((s, p) => s + worth[set.equip[p.id] ?? 'pistol'], 0)
  const extra = set.plan.sliders.granaten - 1
  return { rauch: Math.max(0, Math.round(sum * 0.6) + (sum > 2 ? extra : 0)), blend: Math.max(0, Math.round(sum * 0.6)) }
}

export class LiveControl {
  readonly smokes: Smoke[] = []
  readonly flashes: Flash[] = []
  readonly throws: Throw[] = []
  readonly orders = new Map<string, Command>()
  /** Gegner, die gerade jemand sieht */
  readonly seen = new Set<string>()
  readonly ghosts = new Map<string, Ghost>()
  /** Gehörte Schritte, ungefähr */
  steps: Point[] = []
  facing = new Map<string, number>()
  rauch: number
  blend: number
  request: Request | null = null
  private onYes: (() => void) | null = null
  private onSilence: (() => void) | null = null
  private lastRequest = -REQUEST_GAP
  private nextId = 1
  private asked = new Set<string>()
  private readonly setup: AttackSetup | undefined
  private planned = { rauch: false, blend: false }
  readonly live: LiveRound
  readonly team: 0 | 1

  constructor(live: LiveRound, team: 0 | 1, set: TeamInRound) {
    this.live = live
    this.team = team
    this.setup = set.plan.setup
    const s = supply(set)
    this.rauch = s.rauch
    this.blend = s.blend
    this.look(live.t)
  }

  get own(): Agent[] {
    return this.live.agents.filter((a) => a.team === this.team)
  }

  get enemies(): Agent[] {
    return this.live.agents.filter((a) => a.team !== this.team)
  }

  smoked(x1: number, y1: number, x2: number, y2: number): boolean {
    return this.smokes.some((s) => smokeLine(s, x1, y1, x2, y2))
  }

  /** Spieler schicken. Vor dem Start der Runde ohne Verzögerung */
  send(ids: string[], to: Point) {
    const list = this.own.filter((a) => a.alive && ids.includes(a.p.id))
    list.forEach((a, i) => {
      // Mehrere Spieler verteilen sich um das Ziel
      const ang = (i / list.length) * Math.PI * 2
      const r = list.length > 1 ? 13 : 0
      const goal = snapToFloor(to.x + Math.cos(ang) * r, to.y + Math.sin(ang) * r)
      this.orders.set(a.p.id, { id: a.p.id, to: goal, at: this.live.t + (this.live.t === 0 ? 0 : reaction(a)) })
    })
  }

  /** Auf einen Platz schicken, mit sinnvollen Positionen */
  sendSite(ids: string[], s: Site) {
    const b = this.live.bomb
    const list = this.own.filter((a) => a.alive && ids.includes(a.p.id))
    if (b && this.live.planted === s && list[0]?.side === 'CT') return this.send(ids, b)
    const n = NODES[s]
    const spots: Point[] =
      list[0]?.side === 'CT'
        ? [SPOTS[`${s}1`], SPOTS[`${s}2`], SPOTS[`${s}3`], { x: n.x + 12, y: n.y - 12 }, { x: n.x - 12, y: n.y + 12 }]
        : [0, 1, 2, 3, 4].map((k) => ({ x: n.x + Math.cos(k * 1.257) * 15, y: n.y + Math.sin(k * 1.257) * 15 }))
    // Jeder nimmt den Punkt, der ihm am nächsten liegt
    const free = [...spots]
    for (const a of list) {
      free.sort((p, q) => dist(a.x, a.y, p.x, p.y) - dist(a.x, a.y, q.x, q.y))
      const p = free.shift()!
      this.send([a.p.id], { x: p.x, y: p.y })
    }
  }

  hold(ids: string[]) {
    for (const a of this.own)
      if (a.alive && ids.includes(a.p.id)) this.orders.set(a.p.id, { id: a.p.id, to: { x: a.x, y: a.y }, at: this.live.t + reaction(a) * 0.4 })
  }

  /** Der nächste Spieler in Wurfweite */
  thrower(to: Point, prefer: string[] = []): Agent | null {
    const list = this.own
      .filter((a) => a.alive && dist(a.x, a.y, to.x, to.y) <= THROW_RANGE)
      .sort((a, b) => Number(prefer.includes(b.p.id)) - Number(prefer.includes(a.p.id)) || dist(a.x, a.y, to.x, to.y) - dist(b.x, b.y, to.x, to.y))
    return list[0] ?? null
  }

  throwAt(kind: 'rauch' | 'blend', target: Point, prefer: string[] = []): boolean {
    if (this[kind] <= 0) return false
    const to = snapToFloor(target.x, target.y)
    const a = this.thrower(to, prefer)
    if (!a) return false
    this[kind]--
    const start = this.live.t
    // Wer gut mit Granaten umgeht, wirft schneller
    this.throws.push({ kind, from: { x: a.x, y: a.y }, to, start, land: start + 1.6 - a.p.attrs.utility * 0.04 })
    return true
  }

  answer(yes: boolean) {
    const f = yes ? this.onYes : null
    this.request = null
    this.onYes = null
    this.onSilence = null
    this.lastRequest = this.live.t
    f?.()
  }

  private ask(r: Omit<Request, 'id' | 'until'>, key: string, onYes: () => void, onSilence: (() => void) | null = null) {
    this.asked.add(key)
    this.request = { ...r, id: this.nextId++, until: this.live.t + REQUEST_TIME }
    this.onYes = onYes
    this.onSilence = onSilence
  }

  /** Die Verteidiger hören Lärm und wollen rotieren. Ohne Antwort entscheidet das Team selbst */
  askRotate(s: Site, rotate: () => void) {
    // Eine wartende Frage nach Granaten verfällt dafür
    const near = this.own.filter((a) => a.alive).sort((a, b) => dist(a.x, a.y, NODES[s].x, NODES[s].y) - dist(b.x, b.y, NODES[s].x, NODES[s].y))[0]
    if (!near) return
    const seen = this.enemies.filter((e) => this.seen.has(e.p.id) && dist(e.x, e.y, NODES[s].x, NODES[s].y) < 170).length
    this.ask(
      {
        kind: 'rotation',
        by: near.p.nick,
        text:
          seen >= 3
            ? `Drei oder mehr auf ${s}! Kommt rüber.`
            : seen > 0
              ? `Ich sehe ${seen === 1 ? 'einen' : 'zwei'} bei ${s}. Rotieren?`
              : `Lärm bei ${s}. Rotieren?`,
        yes: 'Rotieren',
        no: 'Stehen bleiben',
        at: NODES[s],
      },
      `rot${s}`,
      rotate,
      rotate,
    )
  }

  /** Granaten aus dem Plan: Sie fliegen kurz vor dem Platz, solange du diese Leute nicht selbst führst */
  private throwPlanned() {
    const { live } = this
    if (live.tIdx !== this.team || live.planted || !live.events.some((e) => e.type === 'execute')) return
    const s = live.target
    const n = NODES[s]
    for (const kind of ['rauch', 'blend'] as const) {
      if (this.planned[kind] || this[kind] <= 0) continue
      // Bei offenem Ziel zählt eine gesetzte Stelle nur für den Platz, an dem sie liegt
      const own = this.setup?.[kind]
      const to = own && dist(own.x, own.y, n.x, n.y) < 210 ? own : NADE_POINT[s][kind]
      const near = this.own.find(
        (a) => a.alive && !a.manual && dist(a.x, a.y, n.x, n.y) < (kind === 'rauch' ? 170 : 130) && dist(a.x, a.y, to.x, to.y) <= THROW_RANGE,
      )
      if (!near || !this.throwAt(kind, to, [near.p.id])) continue
      this.planned[kind] = true
      if (kind === 'rauch') this.asked.add(`rauch${s}`)
    }
  }

  tick(t: number) {
    this.throwPlanned()
    // Befehle, die angekommen sind
    for (const [id, o] of this.orders) {
      if (o.at > t) continue
      const a = this.live.agents.find((x) => x.p.id === id)!
      this.orders.delete(id)
      if (!a.alive) continue
      a.manual = true
      a.way = walkPath(a, o.to)
      // Der neue Platz zählt auch für die Verteidigung
      const site = (['A', 'B'] as Site[]).find((s) => dist(o.to.x, o.to.y, NODES[s].x, NODES[s].y) < 110)
      if (a.side === 'CT') a.spot = { x: o.to.x, y: o.to.y, node: a.node, site: site ?? 'mid' }
    }
    // Granaten, die landen
    for (let i = this.throws.length - 1; i >= 0; i--) {
      const g = this.throws[i]
      if (g.land > t) continue
      this.throws.splice(i, 1)
      if (g.kind === 'rauch') this.smokes.push({ x: g.to.x, y: g.to.y, from: t, until: t + SMOKE_TIME })
      else {
        this.flashes.push({ x: g.to.x, y: g.to.y, t })
        for (const e of this.enemies)
          if (e.alive && dist(e.x, e.y, g.to.x, g.to.y) < FLASH_RADIUS && seeLine(e.x, e.y, g.to.x, g.to.y) && !this.smoked(e.x, e.y, g.to.x, g.to.y))
            e.blindUntil = t + FLASH_TIME
      }
    }
    for (let i = this.smokes.length - 1; i >= 0; i--) if (this.smokes[i].until <= t) this.smokes.splice(i, 1)

    this.look(t)

    // Wer fällt, fragt nicht mehr. Beim Rotieren entscheidet dann das Team
    const gone = this.request && !this.own.some((a) => a.alive && a.p.nick === this.request!.by)
    if (this.request && (gone || t > this.request.until)) {
      const f = this.onSilence
      this.answer(false)
      f?.()
    }
    if (!this.request && t - this.lastRequest > REQUEST_GAP) this.maybeAsk()
  }

  /** Blickrichtung, Sicht und Gehör */
  private look(t: number) {
    const { agents } = this.live
    for (const a of agents) {
      if (!a.alive) continue
      let ang: number
      const foes = agents.filter((e) => e.alive && e.team !== a.team && dist(a.x, a.y, e.x, e.y) < VIEW_RANGE && seeLine(a.x, a.y, e.x, e.y))
      const known = foes.filter((e) => (a.team === this.team ? this.seen.has(e.p.id) : dist(a.x, a.y, e.x, e.y) < NEAR_RANGE))
      known.sort((p, q) => dist(a.x, a.y, p.x, p.y) - dist(a.x, a.y, q.x, q.y))
      if (known[0]) ang = Math.atan2(known[0].y - a.y, known[0].x - a.x)
      else if (a.way.length && !a.inContact) ang = Math.atan2(a.way[0].y - a.y, a.way[0].x - a.x)
      else {
        // Wer hält, schaut dahin, wo der Gegner herkommen muss
        const w = walkPath(a, NODES[a.side === 'CT' ? 'TS' : 'CT'])[0]
        ang = Math.atan2(w.y - a.y, w.x - a.x)
      }
      this.facing.set(a.p.id, ang)
    }
    this.seen.clear()
    this.steps = []
    for (const e of this.enemies) {
      if (!e.alive) {
        this.ghosts.delete(e.p.id)
        continue
      }
      if (this.own.some((a) => a.alive && this.sees(a, e))) {
        this.seen.add(e.p.id)
        this.ghosts.set(e.p.id, { x: e.x, y: e.y, t })
      } else {
        const g = this.ghosts.get(e.p.id)
        if (g && t - g.t > GHOST_TIME) this.ghosts.delete(e.p.id)
        // Schritte: nur die ungefähre Richtung
        if (e.moving && this.own.some((a) => a.alive && dist(a.x, a.y, e.x, e.y) < HEAR_RANGE))
          this.steps.push({ x: Math.round(e.x / 26) * 26, y: Math.round(e.y / 26) * 26 })
      }
    }
  }

  private sees(a: Agent, e: Agent): boolean {
    const d = dist(a.x, a.y, e.x, e.y)
    if (d > VIEW_RANGE || !seeLine(a.x, a.y, e.x, e.y)) return false
    if (d > 22 && this.smoked(a.x, a.y, e.x, e.y)) return false
    if (d < NEAR_RANGE) return true
    const f = this.facing.get(a.p.id) ?? 0
    const ang = Math.atan2(e.y - a.y, e.x - a.x) - f
    return Math.abs(Math.atan2(Math.sin(ang), Math.cos(ang))) < VIEW_ANGLE
  }

  /** Deine Leute melden sich, wenn eine Granate gerade etwas bringt */
  private maybeAsk() {
    const own = this.own.filter((a) => a.alive)
    if (this.blend > 0) {
      for (const e of this.enemies) {
        if (!e.alive || !this.seen.has(e.p.id) || e.blindUntil > this.live.t) continue
        const a = own.find((x) => dist(x.x, x.y, e.x, e.y) > CONTACT_EDGE && dist(x.x, x.y, e.x, e.y) < THROW_RANGE)
        const key = `blend${zoneName(e.x, e.y)}`
        if (!a || this.asked.has(key)) continue
        const p = { x: e.x, y: e.y }
        this.ask({ kind: 'blend', by: a.p.nick, text: `Gegner bei ${zoneName(e.x, e.y)}. Blend rein?`, yes: 'Blend', no: 'Nein', at: p }, key, () => {
          // Der Gegner kann inzwischen weitergelaufen sein
          const now = this.seen.has(e.p.id) && e.alive ? { x: e.x, y: e.y } : p
          this.throwAt('blend', now, [a.p.id])
        })
        return
      }
    }
    if (this.rauch > 0 && !this.live.planted)
      for (const s of ['A', 'B'] as Site[]) {
        const key = `rauch${s}`
        if (this.asked.has(key)) continue
        // Rauch dorthin, wo die Verstärkung herkommt
        const to: Point = NADE_POINT[s].rauch
        const a = own.find((x) => x.side === 'T' && dist(x.x, x.y, NODES[s].x, NODES[s].y) < 170 && dist(x.x, x.y, NODES[s].x, NODES[s].y) > SITE_RADIUS)
        if (!a || dist(a.x, a.y, to.x, to.y) > THROW_RANGE) continue
        this.ask(
          { kind: 'rauch', by: a.p.nick, text: `Rauch auf ${zoneName(to.x, to.y)}, dann gehen wir auf ${s}?`, yes: 'Rauch', no: 'Nein', at: to },
          key,
          () => this.throwAt('rauch', to, [a.p.id]),
        )
        return
      }
  }
}

/** Näher als das wird schon gekämpft, da kommt jede Blend zu spät */
const CONTACT_EDGE = 76
