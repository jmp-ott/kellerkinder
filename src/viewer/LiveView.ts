// Zeichnet eine geführte Runde: Hafen bei Nacht, Licht nur dort, wo deine Leute hinsehen.
// Rechnet nichts aus, liest nur den Stand der Simulation.

import { Application, BlurFilter, Container, Graphics, Rectangle, RenderTexture, Sprite, Text, Texture } from 'pixi.js'
import { FLASH_RADIUS, GHOST_TIME, NEAR_RANGE, SMOKE_RADIUS, SMOKE_TIME, THROW_RANGE, VIEW_ANGLE, VIEW_RANGE, walkPath, type LiveControl } from '../sim/command'
import { MAP_SIZE, NODES, SITE_RADIUS, coverNear, dist } from '../sim/map'
import type { Agent, LiveRound, Point } from '../sim/round'
import { paintHarbour } from './harbour'
import type { Cue, RoundView } from './view'
import { visionPoly } from './vision'

const OWN = 0xff6b1a
const ENEMY = 0x4da3ff
const R = 8.5
/** Näher ran: Der Wasserrand darf angeschnitten sein */
const ZOOM = 1.1

export interface ViewState {
  live: LiveRound
  control: LiveControl
  /** Positionen vor dem letzten Schritt */
  prev: Map<string, [number, number]>
  /** 0 bis 1 zwischen letztem und aktuellem Schritt */
  k: number
  /** Spielzeit, weich */
  t: number
  /** Echte Sekunden seit dem letzten Bild */
  dt: number
  selected: Set<string>
  drag: { ids: string[]; to: Point } | null
  aim: 'rauch' | 'blend' | null
  /** Runde vorbei: alle Gegner aufdecken */
  reveal: boolean
}

interface Particle {
  s: Sprite
  vx: number
  vy: number
  life: number
  max: number
  size: number
  grow: number
}

function glowTexture(stops: [number, string][], size = 128): Texture {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  for (const [p, col] of stops) r.addColorStop(p, col)
  g.fillStyle = r
  g.fillRect(0, 0, size, size)
  return Texture.from(c)
}

function puffTexture(): Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4
    const d = 5 + (i % 7) * 5
    const x = 64 + Math.cos(a) * d
    const y = 64 + Math.sin(a) * d
    const r = g.createRadialGradient(x, y, 0, x, y, 25)
    r.addColorStop(0, `rgba(${200 + (i % 5) * 10},${205 + (i % 5) * 9},${215 + (i % 4) * 9},0.3)`)
    r.addColorStop(1, 'rgba(200,205,215,0)')
    g.fillStyle = r
    g.fillRect(0, 0, 128, 128)
  }
  return Texture.from(c)
}

/** Lampen im Hafen, die auch ohne Spieler leuchten */
const LAMPS: [number, number, number, number][] = [
  [34, 262, 0xffb45e, 44],
  [178, 44, 0xffc27a, 50],
  [324, 122, 0xffb45e, 46],
  [158, 262, 0x9fd0ff, 44],
  [100, 174, 0xffb45e, 34],
  [228, 314, 0xffc27a, 40],
  [270, 184, 0xffe2b0, 40],
  [213, 137, 0xffe2b0, 30],
]

/** Ohne diesen Sprung zieht PixiJS einen Strich vom letzten Punkt zum Bogen */
const arcFrom = (g: Graphics, x: number, y: number, r: number) => g.moveTo(x, y - r)

export class LiveView implements RoundView {
  readonly fingerAbstand = 24
  readonly kamera = null
  private app = new Application()
  private world = new Container()
  private darkScene = new Container()
  private darkTex!: RenderTexture
  private lights: { near: Sprite; nearMask: Graphics; cone: Sprite; coneMask: Graphics }[] = []
  private tint = new Graphics()
  private under = new Graphics()
  private smokeLayer = new Container()
  private puffs: Sprite[] = []
  private glow = new Container()
  private glows: Sprite[] = []
  private glowUsed = 0
  private actors = new Graphics()
  private top = new Graphics()
  private names: { letter: Text; name: Text }[] = []
  private marks: Text[] = []
  private particles: Particle[] = []
  private partLayer = new Container()
  private flashSprite = new Sprite(Texture.WHITE)
  private tex!: { light: Texture; soft: Texture; puff: Texture }
  private alive = true
  private inited = false
  private clock = 0
  private shake = 0
  private eventIdx = 0
  private flashIdx = 0
  private round: LiveRound | null = null
  private tracers: { a: Point; b: Point; life: number; color: number }[] = []
  private decals = new Graphics()
  private bodies: { x: number; y: number; own: boolean }[] = []
  /** Meldet Ereignisse nach außen, etwa für den Ton */
  onCue: ((cue: Cue) => void) | null = null
  readonly ready: Promise<void>
  private size: number

  constructor(parent: HTMLElement, size: number) {
    this.size = size
    this.ready = this.init(parent, size)
  }

  private async init(parent: HTMLElement, size: number) {
    await Promise.all([document.fonts.load('800 20px "Barlow Condensed"'), document.fonts.load('700 10px Barlow')]).catch(() => {})
    const res = Math.min(3, window.devicePixelRatio || 1)
    await this.app.init({ width: size, height: size, background: 0x0a0a0b, antialias: true, resolution: res, autoDensity: true, autoStart: false })
    if (!this.alive) {
      this.app.destroy(true)
      return
    }
    this.app.ticker.stop()
    parent.appendChild(this.app.canvas)
    // Füllt immer den Rahmen, auch wenn sich das Fenster ändert
    Object.assign(this.app.canvas.style, { display: 'block', width: '100%', height: '100%' })
    const scale = size / MAP_SIZE
    this.tex = {
      light: glowTexture([
        [0, 'rgba(255,255,255,1)'],
        [0.55, 'rgba(255,255,255,0.86)'],
        [0.85, 'rgba(255,255,255,0.35)'],
        [1, 'rgba(255,255,255,0)'],
      ]),
      soft: glowTexture([
        [0, 'rgba(255,255,255,1)'],
        [0.25, 'rgba(255,255,255,0.5)'],
        [0.6, 'rgba(255,255,255,0.12)'],
        [1, 'rgba(255,255,255,0)'],
      ]),
      puff: puffTexture(),
    }
    this.world.scale.set(scale * ZOOM)
    this.app.stage.addChild(this.world)

    const px = Math.min(4, scale * res * ZOOM)
    const bg = new Sprite(Texture.from(paintHarbour(px)))
    bg.width = bg.height = MAP_SIZE
    this.world.addChild(bg, this.decals)

    // Dunkelheit: eigene Fläche, aus der die Sicht ausgeschnitten wird
    this.darkTex = RenderTexture.create({ width: MAP_SIZE, height: MAP_SIZE, resolution: Math.min(2, px) })
    const night = new Graphics().rect(0, 0, MAP_SIZE, MAP_SIZE).fill({ color: 0x060a16, alpha: 0.72 })
    this.darkScene.addChild(night)
    for (const [x, y, , r] of LAMPS) {
      const l = this.sprite(this.tex.soft, x, y, r * 2.4)
      l.blendMode = 'erase'
      l.alpha = 0.55
      this.darkScene.addChild(l)
    }
    for (let i = 0; i < 5; i++) {
      const mk = (r: number) => {
        const s = this.sprite(this.tex.light, 0, 0, r * 2)
        const m = new Graphics()
        s.blendMode = 'erase'
        s.mask = m
        this.darkScene.addChild(m, s)
        return [s, m] as const
      }
      const [near, nearMask] = mk(NEAR_RANGE)
      const [cone, coneMask] = mk(VIEW_RANGE)
      this.lights.push({ near, nearMask, cone, coneMask })
    }
    const dark = new Sprite(this.darkTex)
    dark.width = dark.height = MAP_SIZE
    dark.filters = [new BlurFilter({ strength: 1.6, quality: 2 })]

    const lamps = new Container()
    for (const [x, y, c, r] of LAMPS) {
      const l = this.sprite(this.tex.soft, x, y, r * 2)
      l.tint = c
      l.alpha = 0.3
      l.blendMode = 'add'
      const core = this.sprite(this.tex.soft, x, y, 9)
      core.tint = c
      core.blendMode = 'add'
      lamps.addChild(l, core)
    }
    this.tint.blendMode = 'add'
    this.world.addChild(dark, lamps, this.tint, this.under, this.glow, this.actors)
    for (let i = 0; i < 10; i++) {
      const letter = new Text({ text: '', style: { fontFamily: 'Barlow', fontSize: 9.5, fontWeight: '700', fill: 0x0a0a0b } })
      const name = new Text({
        text: '',
        style: { fontFamily: 'Barlow', fontSize: 7.5, fontWeight: '700', fill: 0xffffff, stroke: { color: 0x0a0a0b, width: 2.4 } },
      })
      for (const x of [letter, name]) {
        x.anchor.set(0.5)
        x.resolution = px
        this.world.addChild(x)
      }
      this.names.push({ letter, name })
    }
    this.world.addChild(this.smokeLayer, this.partLayer, this.top)
    for (let i = 0; i < 5; i++) {
      const m = new Text({ text: '?', style: { fontFamily: 'Barlow Condensed', fontSize: 13, fontWeight: '800', fill: ENEMY } })
      m.anchor.set(0.5)
      m.resolution = px
      this.marks.push(m)
      this.world.addChild(m)
    }
    // Rand dunkler, damit der Blick in die Mitte geht
    const vig = new Sprite(
      glowTexture(
        [
          [0, 'rgba(0,0,0,0)'],
          [0.66, 'rgba(0,0,0,0)'],
          [1, 'rgba(0,0,0,0.6)'],
        ],
        256,
      ),
    )
    vig.anchor.set(0.5)
    vig.position.set(MAP_SIZE / 2)
    vig.width = vig.height = MAP_SIZE * 1.42
    this.flashSprite.width = this.flashSprite.height = MAP_SIZE
    this.flashSprite.alpha = 0
    this.world.addChild(vig, this.flashSprite)
    this.app.stage.hitArea = new Rectangle(0, 0, size, size)
    this.inited = true
  }

  private sprite(t: Texture, x: number, y: number, size: number) {
    const s = new Sprite(t)
    s.anchor.set(0.5)
    s.position.set(x, y)
    s.width = s.height = size
    return s
  }

  private addGlow(x: number, y: number, size: number, color: number, alpha: number) {
    let s = this.glows[this.glowUsed]
    if (!s) {
      s = this.sprite(this.tex.soft, 0, 0, 1)
      s.blendMode = 'add'
      this.glows.push(s)
      this.glow.addChild(s)
    }
    this.glowUsed++
    s.visible = true
    s.position.set(x, y)
    s.width = s.height = size
    s.tint = color
    s.alpha = alpha
  }

  private burst(x: number, y: number, color: number, n: number, speed: number, size: number, life = 0.5, grow = 0) {
    for (let i = 0; i < n; i++) {
      const s = this.sprite(this.tex.soft, x, y, size)
      s.tint = color
      s.blendMode = 'add'
      const a = Math.random() * Math.PI * 2
      const v = speed * (0.3 + Math.random() * 0.7)
      this.partLayer.addChild(s)
      const max = life * (0.6 + Math.random() * 0.4)
      this.particles.push({ s, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, size: size * (0.6 + Math.random() * 0.6), grow })
    }
  }

  private shownAt = new Map<string, [number, number]>()
  /** Welcher dieser Spieler steht sichtbar unter dem Finger? */
  pickAt(ids: string[], x: number, y: number): string | null {
    const p = this.toMap(x, y)
    const d = (id: string) => {
      const q = this.shownAt.get(id)
      return q ? dist(q[0], q[1], p.x, p.y) : 999
    }
    const best = [...ids].sort((a, b) => d(a) - d(b))[0]
    return best && d(best) < 23 ? best : null
  }

  /** Von der Stelle im Rahmen (0 bis 1) zum Punkt auf der Karte */
  toMap(x: number, y: number): Point {
    const off = (MAP_SIZE - MAP_SIZE / ZOOM) / 2
    return { x: off + x * (MAP_SIZE / ZOOM), y: off + y * (MAP_SIZE / ZOOM) }
  }

  private reset(live: LiveRound) {
    this.round = live
    this.eventIdx = 0
    this.flashIdx = 0
    this.tracers = []
    this.bodies = []
    this.decals.clear()
    for (const p of this.particles) p.s.destroy()
    this.particles = []
    this.flashSprite.alpha = 0
  }

  private cues(s: ViewState, pos: (a: Agent) => [number, number]) {
    const { live, control } = s
    const by = (id: string) => live.agents.find((a) => a.p.id === id)!
    for (; this.eventIdx < live.events.length; this.eventIdx++) {
      const e = live.events[this.eventIdx]
      if (e.type === 'kill') {
        const v = by(e.victim)
        const w = by(e.killer)
        const [vx, vy] = pos(v)
        const [wx, wy] = pos(w)
        const own = v.team === control.team
        for (let i = 0; i < 3; i++) this.tracers.push({ a: { x: wx, y: wy }, b: { x: vx, y: vy }, life: 0.32 + i * 0.05, color: own ? ENEMY : OWN })
        this.burst(vx, vy, own ? OWN : ENEMY, 16, 75, 8)
        this.burst(vx, vy, 0xffffff, 6, 40, 11, 0.25)
        this.bodies.push({ x: vx, y: vy, own })
        this.decals.circle(vx, vy, 9).fill({ color: 0x1a0606, alpha: 0.5 })
        for (let i = 0; i < 6; i++) {
          const a = Math.random() * 7
          const d = 5 + Math.random() * 9
          this.decals.circle(vx + Math.cos(a) * d, vy + Math.sin(a) * d, 0.8 + Math.random() * 2).fill({ color: 0x2a0808, alpha: 0.6 })
        }
        this.shake = Math.max(this.shake, own ? 5 : 3)
        this.onCue?.(own ? 'verlust' : 'kill')
      } else if (e.type === 'plant') this.onCue?.('bombe')
      else if (e.type === 'explode' && live.bomb) {
        this.burst(live.bomb.x, live.bomb.y, 0xffa040, 46, 190, 40, 1.1, 30)
        this.burst(live.bomb.x, live.bomb.y, 0xffffff, 14, 90, 60, 0.5, 60)
        this.flashSprite.alpha = 0.9
        this.shake = 16
        this.onCue?.('explosion')
      }
    }
    for (; this.flashIdx < control.flashes.length; this.flashIdx++) {
      const f = control.flashes[this.flashIdx]
      this.burst(f.x, f.y, 0xffffff, 12, 120, 34, 0.45, 50)
      this.flashSprite.alpha = Math.max(this.flashSprite.alpha, 0.35)
      this.shake = Math.max(this.shake, 3)
      this.onCue?.('blend')
    }
  }

  render(s: ViewState) {
    if (!this.inited) return
    const { live, control } = s
    if (this.round !== live) this.reset(live)
    this.clock += s.dt
    const time = this.clock
    this.glowUsed = 0
    const pos = (a: Agent): [number, number] => {
      const p = s.prev.get(a.p.id)
      return p && a.alive ? [p[0] + (a.x - p[0]) * s.k, p[1] + (a.y - p[1]) * s.k] : [a.x, a.y]
    }
    this.cues(s, pos)
    const own = control.own
    const at = new Map(live.agents.map((a) => [a.p.id, pos(a)]))
    // Überlappende Figuren leicht auseinanderschieben
    const shown = live.agents.filter((a) => a.alive && (a.team === control.team || s.reveal || control.seen.has(a.p.id)))
    for (let pass = 0; pass < 3; pass++)
      for (let i = 0; i < shown.length; i++)
        for (let j = i + 1; j < shown.length; j++) {
          const p = at.get(shown[i].p.id)!
          const q = at.get(shown[j].p.id)!
          const dx = q[0] - p[0]
          const dy = q[1] - p[1]
          const d = Math.hypot(dx, dy) || 0.01
          if (d >= R * 2.5) continue
          const push = (R * 2.5 - d) / 2
          p[0] -= (dx / d) * push
          p[1] -= (dy / d) * push
          q[0] += (dx / d) * push
          q[1] += (dy / d) * push
        }

    for (const p of at.values()) {
      p[0] = Math.max(39, Math.min(319, p[0]))
      p[1] = Math.max(48, Math.min(308, p[1]))
    }
    this.shownAt = at

    // ---------- Licht ----------
    this.tint.clear()
    own.forEach((a, i) => {
      const l = this.lights[i]
      l.near.visible = l.cone.visible = a.alive
      l.nearMask.clear()
      l.coneMask.clear()
      if (!a.alive) {
        // Leere Masken bleiben gültig, wenn sie außerhalb liegen
        l.nearMask.rect(-9, -9, 1, 1).fill(0xffffff)
        l.coneMask.rect(-9, -9, 1, 1).fill(0xffffff)
        return
      }
      const [x, y] = pos(a)
      const f = this.turn(a.p.id, control.facing.get(a.p.id) ?? 0, s.dt)
      const near = visionPoly(x, y, f, Math.PI, NEAR_RANGE, control.smokes)
      const cone = visionPoly(x, y, f, VIEW_ANGLE, VIEW_RANGE, control.smokes)
      l.nearMask.poly(near).fill(0xffffff)
      l.coneMask.poly(cone).fill(0xffffff)
      l.near.position.set(x, y)
      l.cone.position.set(x, y)
      l.near.alpha = 0.8
      l.cone.alpha = 0.92
      const sel = s.selected.has(a.p.id)
      this.tint.poly(cone).fill({ color: OWN, alpha: sel ? 0.16 : 0.07 })
    })
    this.app.renderer.render({ container: this.darkScene, target: this.darkTex, clear: true, clearColor: [0, 0, 0, 0] })

    const u = this.under
    const g = this.actors
    const top = this.top
    u.clear()
    g.clear()
    top.clear()

    // ---------- Vorschau beim Ziehen: Was sieht er von dort? ----------
    if (s.drag) {
      const { to, ids } = s.drag
      top.poly(visionPoly(to.x, to.y, 0, Math.PI, VIEW_RANGE * 0.8, control.smokes)).fill({ color: 0xffffff, alpha: 0.1 })
      top.poly(visionPoly(to.x, to.y, 0, Math.PI, VIEW_RANGE * 0.8, control.smokes)).stroke({ width: 0.7, color: 0xffffff, alpha: 0.35 })
      for (const id of ids) {
        const a = own.find((x) => x.p.id === id)
        if (a?.alive) this.route(top, at.get(id)!, walkPath(a, to), time, 0xffffff, 0.95)
      }
      // Grün heißt: Hier gibt es Deckung
      this.target(top, to, time, coverNear(to.x, to.y) ? 0x3ddc84 : 0xffffff)
    }

    // ---------- Befehle ----------
    for (const a of own) {
      if (!a.alive) continue
      const o = control.orders.get(a.p.id)
      const sel = s.selected.has(a.p.id)
      if (o) {
        this.route(u, at.get(a.p.id)!, walkPath(a, o.to), time, 0xffc53d, 0.75)
        this.target(u, o.to, time, 0xffc53d)
      } else if (a.way.length && (a.manual || sel || live.t === 0)) {
        this.route(u, at.get(a.p.id)!, a.way, time, OWN, a.manual ? 0.8 : 0.35)
        if (a.manual) this.target(u, a.way[a.way.length - 1], time, OWN)
      }
    }

    // ---------- Wurfweite ----------
    if (s.aim) {
      for (const a of own) if (a.alive) top.circle(...at.get(a.p.id)!, THROW_RANGE).fill({ color: s.aim === 'rauch' ? 0xcfd6e2 : 0xfff2b0, alpha: 0.05 })
    }
    if (control.request) {
      const p = control.request.at
      const w = (time * 1.4) % 1
      top.circle(p.x, p.y, 8 + w * 20).stroke({ width: 1.8, color: 0xffc53d, alpha: 1 - w })
      if (control.request.kind !== 'blend') top.circle(p.x, p.y, 4).fill({ color: 0xffc53d, alpha: 0.9 })
    }

    // ---------- Schritte und letzte Positionen ----------
    if (!s.reveal)
      for (const p of control.steps) {
        const w = (time * 1.1) % 1
        for (const k of [w, (w + 0.5) % 1]) u.circle(p.x, p.y, 4 + k * 16).stroke({ width: 1.4, color: ENEMY, alpha: (1 - k) * 0.7 })
      }
    let gi = 0
    for (const m of this.marks) m.visible = false
    if (!s.reveal)
      for (const [id, gh] of control.ghosts) {
        if (control.seen.has(id) || gi >= this.marks.length) continue
        const al = Math.max(0, 1 - (s.t - gh.t) / GHOST_TIME) * 0.8
        g.circle(gh.x, gh.y, R)
          .fill({ color: 0x0a1420, alpha: al * 0.6 })
          .stroke({ width: 1.4, color: ENEMY, alpha: al })
        const m = this.marks[gi++]
        m.visible = true
        m.alpha = al
        m.position.set(gh.x, gh.y)
      }

    // ---------- Bombe ----------
    if (live.bomb && !live.events.some((e) => e.type === 'explode')) {
      const { x, y } = live.bomb
      const left = 40 - (s.t - live.plantedAt)
      const rate = left < 10 ? 9 : left < 20 ? 6 : 3.4
      const blink = Math.max(0, Math.sin(time * rate))
      this.addGlow(x, y, 60 + blink * 40, 0xff3b30, 0.3 + blink * 0.6)
      g.roundRect(x - 5, y - 3.5, 10, 7, 1.5)
        .fill(0x1b1b1f)
        .stroke({ width: 1.2, color: 0xff5c5c })
      g.circle(x + 2.2, y, 1.4).fill({ color: 0xff5c5c, alpha: 0.4 + blink * 0.6 })
      arcFrom(top, x, y, 14)
        .arc(x, y, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, left / 40))
        .stroke({ width: 1.6, color: 0xff5c5c, alpha: 0.8 })
      if (live.defuseProgress > 0)
        arcFrom(top, x, y, 18)
          .arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * live.defuseProgress)
          .stroke({ width: 3, color: 0x3ddc84 })
    }

    // ---------- Gefallene ----------
    for (const b of this.bodies) {
      g.moveTo(b.x - 4.5, b.y - 4.5)
        .lineTo(b.x + 4.5, b.y + 4.5)
        .moveTo(b.x + 4.5, b.y - 4.5)
        .lineTo(b.x - 4.5, b.y + 4.5)
      g.stroke({ width: 2.6, color: b.own ? 0x9a4a1e : 0x35608c, cap: 'round' })
    }

    // ---------- Spieler ----------
    for (const n of this.names) n.letter.visible = n.name.visible = false
    const planter = live.planted
      ? null
      : shown.find((a) => a.side === 'T' && !a.inContact && dist(a.x, a.y, NODES[live.target].x, NODES[live.target].y) < SITE_RADIUS)
    live.agents.forEach((a, i) => {
      if (!shown.includes(a)) return
      const mine = a.team === control.team
      const color = mine ? OWN : ENEMY
      const [x, y] = at.get(a.p.id)!
      const f = mine ? (this.angles.get(a.p.id) ?? 0) : this.turn(a.p.id, control.facing.get(a.p.id) ?? 0, s.dt)
      const sel = mine && s.selected.has(a.p.id)
      const blind = a.blindUntil > s.t
      this.addGlow(x, y, sel ? 62 : 44, color, sel ? 0.55 : 0.3)
      // Schatten, Waffe, Körper
      g.ellipse(x + 2, y + 3, R, R * 0.9).fill({ color: 0x000000, alpha: 0.45 })
      const len = a.equip === 'awp' ? 19 : a.equip === 'full' ? 16 : a.equip === 'force' ? 14 : 12
      g.moveTo(x + Math.cos(f) * 5, y + Math.sin(f) * 5).lineTo(x + Math.cos(f) * len, y + Math.sin(f) * len)
      g.stroke({ width: 4, color: 0x0a0a0b, cap: 'round' })
      g.moveTo(x + Math.cos(f) * 5, y + Math.sin(f) * 5).lineTo(x + Math.cos(f) * len, y + Math.sin(f) * len)
      g.stroke({ width: 2, color: 0xd8d8de, cap: 'round' })
      g.circle(x, y, R).fill(color).stroke({ width: 1.6, color: 0x0a0a0b })
      g.circle(x - 2.2, y - 2.6, R * 0.55).fill({ color: 0xffffff, alpha: 0.2 })
      if (blind) g.circle(x, y, R).fill({ color: 0xffffff, alpha: 0.75 })
      // Leben als Ring
      const hp = Math.max(0, a.hp / 100)
      const hpCol = hp > 0.6 ? 0x3ddc84 : hp > 0.3 ? 0xffb020 : 0xff5c5c
      arcFrom(g, x, y, R + 2.6)
        .arc(x, y, R + 2.6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hp)
        .stroke({ width: 1.6, color: mine ? hpCol : ENEMY, alpha: 0.95 })
      if (sel) {
        const pulse = 1 + Math.sin(time * 6) * 0.08
        for (let k = 0; k < 4; k++) {
          const s0 = time * 0.9 + (k * Math.PI) / 2
          const rr = (R + 7) * pulse
          top.moveTo(x + Math.cos(s0) * rr, y + Math.sin(s0) * rr)
          top.arc(x, y, rr, s0, s0 + 1).stroke({ width: 2, color: 0xffffff, cap: 'round' })
        }
      }
      if (a === planter && live.plantProgress > 0) {
        arcFrom(top, x, y, R + 6)
          .arc(x, y, R + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * live.plantProgress)
          .stroke({ width: 2.4, color: 0xffc53d })
      }
      const n = this.names[i]
      n.letter.visible = n.name.visible = true
      n.letter.text = a.p.nick[0].toUpperCase()
      n.letter.position.set(x, y + 0.4)
      n.name.text = a.p.nick
      n.name.style.fill = mine ? 0xffffff : 0xb9dcff
      n.name.position.set(x, y + R + 8)
      // Feuergefecht
      if (a.inContact && !live.done && live.t > 0 && Math.random() < s.dt * 11) {
        const foe = live.agents
          .filter((e) => e.alive && e.inContact && e.team !== a.team)
          .sort((p, q) => dist(a.x, a.y, p.x, p.y) - dist(a.x, a.y, q.x, q.y))[0]
        if (foe) {
          const q = at.get(foe.p.id)!
          const mx = x + Math.cos(f) * len
          const my = y + Math.sin(f) * len
          this.tracers.push({
            a: { x: mx, y: my },
            b: { x: q[0] + (Math.random() - 0.5) * 22, y: q[1] + (Math.random() - 0.5) * 22 },
            life: 0.13,
            color: mine ? 0xffd9a0 : 0xbfe0ff,
          })
          this.burst(mx, my, 0xffd48a, 2, 26, 15, 0.12)
          this.shake = Math.max(this.shake, 0.9)
          this.onCue?.('schuss')
        }
      }
    })

    // ---------- Schüsse ----------
    this.tracers = this.tracers.filter((tr) => (tr.life -= s.dt) > 0)
    for (const tr of this.tracers) {
      const al = Math.min(1, tr.life * 7)
      top
        .moveTo(tr.a.x, tr.a.y)
        .lineTo(tr.b.x, tr.b.y)
        .stroke({ width: 3.4, color: tr.color, alpha: al * 0.28, cap: 'round' })
      top.moveTo(tr.a.x, tr.a.y).lineTo(tr.b.x, tr.b.y).stroke({ width: 1, color: 0xffffff, alpha: al, cap: 'round' })
      this.addGlow(tr.a.x, tr.a.y, 46, 0xffc070, al * 0.7)
    }

    // ---------- Granaten im Flug ----------
    for (const th of control.throws) {
      const q = Math.max(0, Math.min(1, (s.t - th.start) / (th.land - th.start)))
      const x = th.from.x + (th.to.x - th.from.x) * q
      const y = th.from.y + (th.to.y - th.from.y) * q - Math.sin(q * Math.PI) * 16
      top.circle(th.to.x, th.to.y, th.kind === 'rauch' ? SMOKE_RADIUS : FLASH_RADIUS).stroke({ width: 1, color: 0xffffff, alpha: 0.35 })
      top
        .circle(x, y, 2.8)
        .fill(th.kind === 'rauch' ? 0xb8c0cc : 0xffffff)
        .stroke({ width: 1, color: 0x0a0a0b })
    }

    // ---------- Rauch ----------
    let pi = 0
    for (const sm of control.smokes) {
      const age = s.t - sm.from
      const fade = Math.min(1, age / 0.8) * Math.min(1, Math.max(0, (sm.until - s.t) / 2))
      for (let k = 0; k < 11; k++) {
        let p = this.puffs[pi]
        if (!p) {
          p = this.sprite(this.tex.puff, 0, 0, 1)
          this.puffs.push(p)
          this.smokeLayer.addChild(p)
        }
        pi++
        const a = k * 2.4 + time * 0.12 * (k % 2 ? 1 : -1)
        const d = (k / 11) * SMOKE_RADIUS * 0.85 * Math.min(1, 0.4 + age)
        p.visible = true
        p.position.set(sm.x + Math.cos(a) * d, sm.y + Math.sin(a) * d)
        p.rotation = time * 0.15 * (k % 2 ? 1 : -1) + k
        p.width = p.height = SMOKE_RADIUS * 2.35 * (0.8 + 0.2 * Math.sin(time * 0.7 + k))
        p.alpha = 0.78 * fade
        p.tint = k % 3 ? 0xaeb6c4 : 0x8a92a2
      }
      arcFrom(top, sm.x, sm.y, SMOKE_RADIUS + 2)
        .arc(sm.x, sm.y, SMOKE_RADIUS + 2, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * (sm.until - s.t)) / SMOKE_TIME)
        .stroke({ width: 1, color: 0xffffff, alpha: 0.4 })
    }
    for (let i = pi; i < this.puffs.length; i++) this.puffs[i].visible = false
    for (let i = this.glowUsed; i < this.glows.length; i++) this.glows[i].visible = false

    // ---------- Funken, Beben, Blitz ----------
    this.particles = this.particles.filter((p) => {
      p.life -= s.dt
      if (p.life <= 0) {
        p.s.destroy()
        return false
      }
      p.s.x += p.vx * s.dt
      p.s.y += p.vy * s.dt
      p.vx *= 1 - s.dt * 3
      p.vy *= 1 - s.dt * 3
      const q = p.life / p.max
      p.s.alpha = q
      p.s.width = p.s.height = p.size * (0.4 + 0.6 * q) + p.grow * (1 - q)
      return true
    })
    this.flashSprite.alpha = Math.max(0, this.flashSprite.alpha - s.dt * 1.8)
    this.shake = Math.max(0, this.shake - s.dt * 14)
    const sh = this.shake * (this.size / MAP_SIZE) * 0.6
    const base = (this.size * (1 - ZOOM)) / 2
    this.world.position.set(base + (Math.random() - 0.5) * sh, base + (Math.random() - 0.5) * sh)
    this.app.renderer.render(this.app.stage)
  }

  private angles = new Map<string, number>()
  /** Blickrichtung weich nachführen */
  private turn(id: string, to: number, dt: number): number {
    const cur = this.angles.get(id) ?? to
    const d = Math.atan2(Math.sin(to - cur), Math.cos(to - cur))
    const next = cur + d * Math.min(1, dt * 7)
    this.angles.set(id, next)
    return next
  }

  /** Laufweg als wandernde Striche */
  private route(g: Graphics, from: [number, number], pts: Point[], time: number, color: number, alpha: number) {
    let [x, y] = from
    let off = -((time * 18) % 10)
    for (const p of pts) {
      const len = Math.hypot(p.x - x, p.y - y)
      if (len < 0.5) continue
      const ux = (p.x - x) / len
      const uy = (p.y - y) / len
      let d = off
      for (; d < len; d += 10) {
        const a = Math.max(0, d)
        const b = Math.min(len, d + 5.5)
        if (b > a) g.moveTo(x + ux * a, y + uy * a).lineTo(x + ux * b, y + uy * b)
      }
      off = d - len
      x = p.x
      y = p.y
    }
    g.stroke({ width: 1.9, color, alpha, cap: 'round' })
  }

  private target(g: Graphics, p: Point, time: number, color: number) {
    const r = 6.5 + Math.sin(time * 5) * 1
    g.circle(p.x, p.y, r).stroke({ width: 1.6, color, alpha: 0.95 })
    g.circle(p.x, p.y, 1.8).fill(color)
  }

  destroy() {
    this.alive = false
    if (this.inited) {
      this.inited = false
      this.darkTex.destroy(true)
      this.app.destroy(true, { children: true })
    }
  }
}
