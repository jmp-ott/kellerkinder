// Die Lagekarte in 3D: der Hafen aus der Luft, dazu Symbole, Laufwege und Rauch.
// Rechnet nichts aus, liest nur den Stand der Simulation.

import { AdditiveBlending, NormalBlending, PCFShadowMap, PerspectiveCamera, Plane, Raycaster, Sprite, SpriteMaterial, Vector2, Vector3, WebGLRenderer, type Texture } from 'three'
import { FLASH_RADIUS, GHOST_TIME, NEAR_RANGE, SMOKE_RADIUS, SMOKE_TIME, THROW_RANGE, VIEW_ANGLE, VIEW_RANGE, walkPath } from '../../sim/command'
import { MAP_SIZE, NODES, OUTER, SITE_RADIUS, coverNear, dist } from '../../sim/map'
import type { Agent, LiveRound, Point } from '../../sim/round'
import type { Cue, Kamera, RoundView, ViewState } from '../view'
import { visionPoly } from '../vision'
import { FIGUR_HOEHE, Figuren, type Figur } from './figur'
import { LAMPEN, NEBEL, baueWelt, rauchTextur, scheinTextur, type Welt } from './welt'
import { VIS_SIZE, createLicht, type Licht } from './licht'

const OWN = '#FF6B1A'
const ENEMY = '#4DA3FF'
const GOLD = '#FFC53D'
const FOV = 30
const SX = VIS_SIZE / MAP_SIZE
const MITTE: Point = { x: OUTER[0] + OUTER[2] / 2, y: OUTER[1] + OUTER[3] / 2 }

interface Funke {
  s: Sprite
  v: Vector3
  leben: number
  max: number
  groesse: number
  wachs: number
  schwer: number
}

const klemm = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

export class Lage3D implements RoundView {
  onCue: ((cue: Cue) => void) | null = null
  private renderer: WebGLRenderer
  private cam = new PerspectiveCamera(FOV, 1, 10, 4200)
  private licht: Licht
  private welt: Welt
  private figuren: Figuren
  private figur = new Map<string, Figur>()
  private overlay = document.createElement('canvas')
  private g: CanvasRenderingContext2D
  private w = 1
  private h = 1
  private dpr = 1
  private beobachter: ResizeObserver
  private schein: Texture
  private puff: Texture
  private rauch: Sprite[] = []
  private funken: Funke[] = []
  private round: LiveRound | null = null
  private eventIdx = 0
  private flashIdx = 0
  private spuren: { a: Vector3; b: Vector3; leben: number; farbe: string }[] = []
  private lichter: { x: number; y: number; z: number; r: number; farbe: number; kraft: number; ab: number }[] = []
  private blitz = 0
  private beben = 0
  private uhr = 0
  private scan = 0
  private winkel = new Map<string, number>()
  private symbole = new Map<string, [number, number]>()
  private bild = 0
  private langsam = 0
  private zuletzt = 0
  /** Ziel und aktueller Stand der Kamera */
  private soll = { x: MITTE.x, z: MITTE.y, d: 700, yaw: 0, neig: 0 }
  private ist = { x: MITTE.x, z: MITTE.y, d: 1000, yaw: -0.5, neig: 0 }
  private dUeber = 700
  /** Bleibt die Kamera am eigenen Team? */
  private folgt = true
  /** So beginnt jede neue Runde. Selbst schieben pausiert das Folgen nur bis dahin */
  private folgtImmer = true
  private strahl = new Raycaster()
  private grund = new Plane(new Vector3(0, 1, 0), 0)

  constructor(parent: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    // Der Hafen bewegt sich nicht: Schatten nur einmal rechnen
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.needsUpdate = true
    this.renderer.toneMapping = 4 // ACES
    this.renderer.toneMappingExposure = 1.05
    this.renderer.setClearColor(NEBEL)
    this.licht = createLicht(LAMPEN)
    this.welt = baueWelt(this.licht)
    this.schein = scheinTextur([
      [0, 'rgba(255,255,255,1)'],
      [0.25, 'rgba(255,255,255,0.5)'],
      [0.6, 'rgba(255,255,255,0.12)'],
      [1, 'rgba(255,255,255,0)'],
    ])
    this.puff = rauchTextur()
    this.figuren = new Figuren(this.schein)
    this.g = this.overlay.getContext('2d')!
    for (const c of [this.renderer.domElement, this.overlay]) {
      Object.assign(c.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', pointerEvents: 'none' })
      parent.appendChild(c)
    }
    this.dpr = Math.min(2, window.devicePixelRatio || 1)
    this.beobachter = new ResizeObserver(() => this.groesse(parent.clientWidth, parent.clientHeight))
    this.beobachter.observe(parent)
    this.groesse(parent.clientWidth, parent.clientHeight)
    this.ist.d = this.dUeber * 1.5
  }

  private groesse(w: number, h: number) {
    if (!w || !h) return
    const war = this.dUeber
    this.w = w
    this.h = h
    this.renderer.setPixelRatio(this.dpr)
    this.renderer.setSize(w, h, false)
    const od = Math.min(3, window.devicePixelRatio || 1)
    this.overlay.width = Math.round(w * od)
    this.overlay.height = Math.round(h * od)
    this.g.setTransform(od, 0, 0, od, 0, 0)
    this.cam.aspect = w / h
    // Unten liegen Knöpfe und Kompass, deshalb rückt die Karte etwas nach oben
    this.cam.setViewOffset(w, h, 0, 24, w, h)
    this.cam.updateProjectionMatrix()
    const t = Math.tan((FOV * Math.PI) / 360)
    this.dUeber = Math.max((OUTER[2] / 2 + 48) / (t * this.cam.aspect), ((OUTER[3] / 2 + 4) / t) * (h / (h - 58)))
    this.soll.d *= this.dUeber / war
  }

  // ---------- Kamera ----------
  readonly kamera: Kamera = {
    schieben: (dx, dy) => {
      this.folgt = false
      const k = (2 * this.ist.d * Math.tan((FOV * Math.PI) / 360)) / this.h
      const c = Math.cos(this.ist.yaw)
      const s = Math.sin(this.ist.yaw)
      const vor = (dy * k) / Math.sin(this.neigung())
      const [mx, mz] = [-dx * k * c - vor * s, dx * k * s - vor * c]
      for (const v of [this.soll, this.ist]) {
        v.x = klemm(v.x + mx, OUTER[0], OUTER[0] + OUTER[2])
        v.z = klemm(v.z + mz, OUTER[1], OUTER[1] + OUTER[3])
      }
    },
    zoomen: (f, x, y) => {
      this.folgt = false
      const vorher = this.soll.d
      this.soll.d = klemm(this.soll.d / f, 130, this.dUeber * 1.12)
      // Der Punkt unter den Fingern bleibt ungefähr, wo er ist
      const p = this.toMap(x / this.w, y / this.h)
      const k = 1 - this.soll.d / vorher
      this.soll.x = klemm(this.soll.x + (p.x - this.soll.x) * k, OUTER[0], OUTER[0] + OUTER[2])
      this.soll.z = klemm(this.soll.z + (p.y - this.soll.z) * k, OUTER[1], OUTER[1] + OUTER[3])
    },
    drehen: (w) => {
      this.soll.yaw += w
      this.ist.yaw += w
    },
    neigen: (dy) => {
      this.soll.neig = klemm(this.soll.neig + dy * 0.005, -0.5, 0.45)
    },
    folgen: (an) => {
      this.folgt = this.folgtImmer = an
      if (an) this.soll.neig = 0
    },
    folgt: () => this.folgt,
    zeigen: (p) => {
      const [x, y] = this.px(p.x, 6, p.y)
      if (x > 34 && y > 60 && x < this.w - 34 && y < this.h - 60) return
      this.soll.x = p.x
      this.soll.z = p.y
      this.soll.d = Math.min(this.soll.d, this.dUeber * 0.6)
    },
    ueberblick: () => {
      this.folgt = false
      this.soll = { x: MITTE.x, z: MITTE.y, d: this.dUeber, yaw: Math.round(this.ist.yaw / (Math.PI * 2)) * Math.PI * 2, neig: 0 }
    },
  }

  /** Hält das eigene Team im Bild. Beim Befehlen steht die Karte still */
  private folge(s: ViewState, pos: (a: Agent) => [number, number], dt: number, sofort: boolean) {
    if (!this.folgt || s.selected.size || s.drag || s.aim) return
    const own = s.control.own.filter((a) => a.alive)
    let [x, z, d] = [MITTE.x, MITTE.y, this.dUeber]
    if (own.length && !s.reveal) {
      const p = own.map(pos)
      // Wer gerade gesehen wird, gehört mit ins Bild
      for (const e of s.control.enemies) if (e.alive && s.control.seen.has(e.p.id)) p.push(pos(e))
      const xs = p.map((q) => q[0])
      const zs = p.map((q) => q[1])
      const [x1, x2, z1, z2] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
      const t = Math.tan((FOV * Math.PI) / 360)
      x = (x1 + x2) / 2
      z = (z1 + z2) / 2
      d = klemm(Math.max(((x2 - x1) / 2 + 62) / (t * this.cam.aspect), ((z2 - z1) / 2 + 88) / t), this.dUeber * 0.42, this.dUeber)
      // Am Rand des Hafens nicht aufs offene Wasser schauen
      const rahmen = (v: number, von: number, lang: number, halb: number, luft: number) =>
        halb - luft >= lang / 2 ? von + lang / 2 : klemm(v, von + halb - luft, von + lang - halb + luft)
      x = rahmen(x, OUTER[0], OUTER[2], d * t * this.cam.aspect, 34)
      z = rahmen(z, OUTER[1], OUTER[3], d * t, 66)
    }
    const q = sofort ? 1 : 1 - Math.exp(-dt * 1.5)
    this.soll.x += (x - this.soll.x) * q
    this.soll.z += (z - this.soll.z) * q
    this.soll.d += (d - this.soll.d) * q
  }

  /** Von weit oben fast senkrecht, aus der Nähe flacher */
  private neigung() {
    const k = klemm((this.ist.d - 130) / (this.dUeber - 130), 0, 1)
    return klemm(0.76 + 0.4 * k + this.ist.neig, 0.55, 1.5)
  }

  private stelleKamera(dt: number) {
    const q = 1 - Math.exp(-dt * 7)
    const [a, b] = [this.ist, this.soll]
    for (const k of ['x', 'z', 'd', 'yaw', 'neig'] as const) a[k] += (b[k] - a[k]) * q
    const n = this.neigung()
    const r = Math.cos(n) * a.d
    const s = this.beben * a.d * 0.0011
    const j = () => (Math.random() - 0.5) * s
    // Gebäude sind hoch: Blickpunkt etwas über dem Boden
    this.cam.position.set(a.x + Math.sin(a.yaw) * r + j(), Math.sin(n) * a.d + j(), a.z + Math.cos(a.yaw) * r + j())
    this.cam.lookAt(a.x + j(), 0, a.z + j())
    this.cam.updateMatrixWorld()
  }

  private v = new Vector3()
  private px(x: number, y: number, z: number): [number, number] {
    this.v.set(x, y, z).project(this.cam)
    return [(this.v.x * 0.5 + 0.5) * this.w, (0.5 - this.v.y * 0.5) * this.h]
  }

  toMap(x: number, y: number): Point {
    this.strahl.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), this.cam)
    const p = this.strahl.ray.intersectPlane(this.grund, new Vector3())
    return p ? { x: p.x, y: p.z } : { ...MITTE }
  }

  pickAt(ids: string[], x: number, y: number): string | null {
    let best: string | null = null
    let bd = 30
    for (const id of ids) {
      const s = this.symbole.get(id)
      if (!s) continue
      const d = Math.hypot(s[0] - x * this.w, s[1] - y * this.h)
      if (d < bd) [best, bd] = [id, d]
    }
    return best
  }

  // ---------- Effekte ----------
  private funke(x: number, y: number, z: number, farbe: number, n: number, tempo: number, groesse: number, leben = 0.5, wachs = 0, schwer = 60) {
    for (let i = 0; i < n; i++) {
      const s = new Sprite(new SpriteMaterial({ map: this.schein, color: farbe, blending: AdditiveBlending, transparent: true, depthWrite: false }))
      s.renderOrder = 5
      s.position.set(x, y, z)
      const a = Math.random() * Math.PI * 2
      const t = tempo * (0.3 + Math.random() * 0.7)
      const max = leben * (0.6 + Math.random() * 0.4)
      this.welt.scene.add(s)
      this.funken.push({
        s,
        v: new Vector3(Math.cos(a) * t, Math.random() * tempo * 0.8, Math.sin(a) * t),
        leben: max,
        max,
        groesse: groesse * (0.6 + Math.random() * 0.6),
        wachs,
        schwer,
      })
    }
  }

  private neueRunde(live: LiveRound, flashes: number) {
    this.round = live
    this.folgt = this.folgtImmer
    // Wer mitten in der Runde umschaltet, soll nicht alle Treffer noch einmal sehen
    this.eventIdx = live.events.length
    this.flashIdx = flashes
    this.spuren = []
    this.lichter = []
    this.blitz = 0
    this.scan = 0
    for (const f of this.figur.values()) f.dispose()
    this.figur.clear()
    for (const f of this.funken) this.weg(f)
    this.funken = []
  }

  private weg(f: Funke) {
    f.s.removeFromParent()
    f.s.material.dispose()
  }

  private ereignisse(s: ViewState, pos: (a: Agent) => [number, number]) {
    const { live, control } = s
    const by = (id: string) => live.agents.find((a) => a.p.id === id)!
    for (; this.eventIdx < live.events.length; this.eventIdx++) {
      const e = live.events[this.eventIdx]
      if (e.type === 'kill') {
        const v = by(e.victim)
        const [vx, vz] = pos(v)
        const [wx, wz] = pos(by(e.killer))
        const eigen = v.team === control.team
        for (let i = 0; i < 3; i++)
          this.spuren.push({ a: new Vector3(wx, 8.5, wz), b: new Vector3(vx, 8 + i, vz), leben: 0.3 + i * 0.05, farbe: eigen ? ENEMY : OWN })
        this.funke(vx, 8, vz, eigen ? 0xff6b1a : 0x4da3ff, 14, 55, 6, 0.6)
        this.lichter.push({ x: vx, y: 10, z: vz, r: 60, farbe: eigen ? 0xff6b1a : 0x4da3ff, kraft: 5, ab: 9 })
        this.beben = Math.max(this.beben, eigen ? 5 : 3)
        this.onCue?.(eigen ? 'verlust' : 'kill')
      } else if (e.type === 'plant') this.onCue?.('bombe')
      else if (e.type === 'explode' && live.bomb) {
        const { x, y } = live.bomb
        this.funke(x, 8, y, 0xff9a3a, 46, 130, 34, 1.5, 40, 30)
        this.funke(x, 14, y, 0xfff0d0, 12, 50, 70, 0.7, 90, 0)
        this.funke(x, 10, y, 0x8a4a22, 16, 40, 46, 2.6, 70, -14)
        this.lichter.push({ x, y: 30, z: y, r: 260, farbe: 0xffa040, kraft: 14, ab: 14 })
        this.blitz = 0.9
        this.beben = 16
        this.onCue?.('explosion')
      }
    }
    for (; this.flashIdx < control.flashes.length; this.flashIdx++) {
      const f = control.flashes[this.flashIdx]
      this.funke(f.x, 10, f.y, 0xffffff, 10, 70, 26, 0.45, 40, 0)
      this.lichter.push({ x: f.x, y: 14, z: f.y, r: 150, farbe: 0xffffff, kraft: 16, ab: 34 })
      this.blitz = Math.max(this.blitz, 0.3)
      this.beben = Math.max(this.beben, 3)
      this.onCue?.('blend')
    }
  }

  private dreh(id: string, to: number, dt: number): number {
    const cur = this.winkel.get(id) ?? to
    const next = cur + Math.atan2(Math.sin(to - cur), Math.cos(to - cur)) * Math.min(1, dt * 7)
    this.winkel.set(id, next)
    return next
  }

  /** Sichtflächen aufs Lagebild malen: rot = gesehen, grün = ausgewählt, blau = Vorschau */
  private maleSicht(s: ViewState, pos: (a: Agent) => [number, number]) {
    const v = this.licht.vis
    v.setTransform(1, 0, 0, 1, 0, 0)
    v.globalCompositeOperation = 'source-over'
    v.globalAlpha = 1
    v.fillStyle = '#000'
    v.fillRect(0, 0, VIS_SIZE, VIS_SIZE)
    v.setTransform(SX, 0, 0, SX, 0, 0)
    v.globalCompositeOperation = 'lighter'
    const flaeche = (poly: number[]) => {
      v.beginPath()
      for (let i = 0; i < poly.length; i += 2) v.lineTo(poly[i], poly[i + 1])
      v.closePath()
    }
    const { control } = s
    for (const a of control.own) {
      if (!a.alive) continue
      const [x, y] = pos(a)
      const f = this.winkel.get(a.p.id) ?? 0
      const licht = (r: number) => {
        const g = v.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, 'rgb(230,0,0)')
        g.addColorStop(0.7, 'rgb(205,0,0)')
        g.addColorStop(1, 'rgb(60,0,0)')
        return g
      }
      flaeche(visionPoly(x, y, f, Math.PI, NEAR_RANGE, control.smokes))
      v.fillStyle = licht(NEAR_RANGE)
      v.fill()
      flaeche(visionPoly(x, y, f, VIEW_ANGLE, VIEW_RANGE, control.smokes))
      v.fillStyle = licht(VIEW_RANGE)
      v.fill()
      const gew = s.selected.has(a.p.id)
      v.fillStyle = gew ? 'rgb(0,90,0)' : 'rgb(0,22,0)'
      v.fill()
      v.strokeStyle = gew ? 'rgb(0,255,0)' : 'rgb(0,130,0)'
      v.lineWidth = 1.3
      v.stroke()
    }
    if (s.drag) {
      const { to } = s.drag
      flaeche(visionPoly(to.x, to.y, 0, Math.PI, VIEW_RANGE * 0.8, control.smokes))
      v.fillStyle = 'rgb(0,0,150)'
      v.fill()
      v.strokeStyle = 'rgb(0,0,255)'
      v.lineWidth = 1.4
      v.stroke()
    }
    this.licht.visTex.needsUpdate = true
  }

  render(s: ViewState) {
    const { live, control } = s
    const neu = this.round !== live
    if (neu) this.neueRunde(live, control.flashes.length)
    // Zu langsam? Dann lieber etwas gröber als ruckelig. Im Stromsparmodus sind 30 Bilder (33 ms) normal
    const jetzt = performance.now()
    const ms = jetzt - this.zuletzt
    this.zuletzt = jetzt
    if (ms < 250) this.langsam = this.langsam * 0.97 + ms * 0.03
    if (this.bild > 90 && this.langsam > 40 && this.dpr > 1.05) {
      this.dpr = Math.max(1, this.dpr - 0.35)
      this.langsam = 16
      this.bild = 0
      this.groesse(this.w, this.h)
    }
    this.bild++
    // Kamera und Lichter laufen auch in der Pause weiter
    const echt = Math.min(0.05, ms / 1000)
    this.uhr += echt
    const zeit = this.uhr
    const pos = (a: Agent): [number, number] => {
      const p = s.prev.get(a.p.id)
      return p && a.alive ? [p[0] + (a.x - p[0]) * s.k, p[1] + (a.y - p[1]) * s.k] : [a.x, a.y]
    }
    this.folge(s, pos, echt, neu)
    this.stelleKamera(echt)
    const u = this.licht.uniforms
    u.uZeit.value = zeit
    this.scan += echt
    u.uScan.value = this.scan < 1.3 ? this.scan * 340 : -1
    this.licht.leeren()
    this.ereignisse(s, pos)

    // ---------- Figuren ----------
    const sichtbar = live.agents.filter((a) => a.team === control.team || s.reveal || control.seen.has(a.p.id) || !a.alive)
    const at = new Map(live.agents.map((a) => [a.p.id, pos(a)]))
    const lebend = sichtbar.filter((a) => a.alive)
    for (let pass = 0; pass < 3; pass++)
      for (let i = 0; i < lebend.length; i++)
        for (let j = i + 1; j < lebend.length; j++) {
          const p = at.get(lebend[i].p.id)!
          const q = at.get(lebend[j].p.id)!
          const dx = q[0] - p[0]
          const dy = q[1] - p[1]
          const d = Math.hypot(dx, dy) || 0.01
          if (d >= 10) continue
          const m = (10 - d) / 2
          p[0] -= (dx / d) * m
          p[1] -= ((dy || 0.01) / d) * m
          q[0] += (dx / d) * m
          q[1] += ((dy || 0.01) / d) * m
        }
    for (const [id, f] of this.figur) if (!sichtbar.some((a) => a.p.id === id)) f.gruppe.visible = false
    for (const a of sichtbar) {
      const eigen = a.team === control.team
      let f = this.figur.get(a.p.id)
      if (!f) {
        f = this.figuren.neu(this.welt.scene, eigen)
        this.figur.set(a.p.id, f)
      }
      f.gruppe.visible = true
      const [x, y] = at.get(a.p.id)!
      const blick = a.alive ? this.dreh(a.p.id, control.facing.get(a.p.id) ?? 0, s.dt) : (this.winkel.get(a.p.id) ?? 0)
      const kampf = a.alive && a.inContact && !live.done && live.t > 0
      f.setze(x, y, blick, s.dt, {
        lebt: a.alive,
        waffe: a.equip === 'awp' ? 2 : a.equip === 'full' || a.equip === 'force' ? 1 : 0,
        gewaehlt: eigen && s.selected.has(a.p.id),
        blind: a.blindUntil > s.t,
        feuer: kampf,
      })
      if (kampf && Math.random() < s.dt * 11) {
        const feind = lebend.filter((e) => e.inContact && e.team !== a.team).sort((p, q) => dist(a.x, a.y, p.x, p.y) - dist(a.x, a.y, q.x, q.y))[0]
        if (feind) {
          const q = at.get(feind.p.id)!
          const mx = x + Math.cos(blick) * 8
          const mz = y + Math.sin(blick) * 8
          const j = () => (Math.random() - 0.5) * 16
          this.spuren.push({ a: new Vector3(mx, 8.5, mz), b: new Vector3(q[0] + j(), 6 + Math.random() * 6, q[1] + j()), leben: 0.13, farbe: eigen ? '#FFD9A0' : '#BFE0FF' })
          this.funke(mx, 8.5, mz, 0xffd48a, 2, 20, 11, 0.12)
          this.lichter.push({ x: mx, y: 9, z: mz, r: 62, farbe: 0xffc070, kraft: 5, ab: 45 })
          this.beben = Math.max(this.beben, 0.8)
          this.onCue?.('schuss')
        }
      }
    }
    if (this.bild % 2 || s.drag) this.maleSicht(s, pos)

    // ---------- Rauch ----------
    let ri = 0
    for (const sm of control.smokes) {
      const alter = s.t - sm.from
      const da = Math.min(1, alter / 0.8) * Math.min(1, Math.max(0, (sm.until - s.t) / 2))
      for (let k = 0; k < 20; k++) {
        let p = this.rauch[ri]
        if (!p) {
          p = new Sprite(new SpriteMaterial({ map: this.puff, transparent: true, depthWrite: false, blending: NormalBlending }))
          p.renderOrder = 4
          this.rauch.push(p)
          this.welt.scene.add(p)
        }
        ri++
        const a = k * 2.4 + zeit * 0.1 * (k % 2 ? 1 : -1)
        const r = Math.sqrt(k / 20) * SMOKE_RADIUS * 0.8 * Math.min(1, 0.35 + alter)
        const hoch = 9 + ((k * 7) % 5) * 4 * (1 - k / 26)
        p.visible = true
        p.position.set(sm.x + Math.cos(a) * r, hoch + Math.sin(zeit * 0.6 + k) * 1.2, sm.y + Math.sin(a) * r)
        p.scale.setScalar(SMOKE_RADIUS * 1.7 * (0.85 + 0.15 * Math.sin(zeit * 0.7 + k)))
        p.material.opacity = 0.85 * da
        p.material.rotation = zeit * 0.12 * (k % 2 ? 1 : -1) + k
        p.material.color.set(hoch > 16 ? 0xd3dbe6 : hoch > 11 ? 0xa9b4c3 : 0x7f8a9a)
      }
    }
    for (let i = ri; i < this.rauch.length; i++) this.rauch[i].visible = false

    // ---------- Funken und kurze Lichter ----------
    this.funken = this.funken.filter((f) => {
      f.leben -= s.dt
      if (f.leben <= 0) {
        this.weg(f)
        return false
      }
      f.v.y -= f.schwer * s.dt
      f.s.position.addScaledVector(f.v, s.dt)
      if (f.s.position.y < 0.6) f.s.position.y = 0.6
      f.v.multiplyScalar(1 - s.dt * 2.4)
      const q = f.leben / f.max
      f.s.material.opacity = q
      f.s.scale.setScalar(f.groesse * (0.4 + 0.6 * q) + f.wachs * (1 - q))
      return true
    })
    const bombe = live.bomb && !live.events.some((e) => e.type === 'explode') ? live.bomb : null
    const rest = 40 - (s.t - live.plantedAt)
    const blink = bombe ? Math.max(0, Math.sin(zeit * (rest < 10 ? 9 : rest < 20 ? 6 : 3.4))) : 0
    if (bombe) this.licht.blitz(bombe.x, 8, bombe.y, 75, 0xff3b30, 0.7 + blink * 3)
    this.lichter = this.lichter.filter((l) => (l.kraft -= l.ab * s.dt) > 0)
    for (const l of [...this.lichter].sort((a, b) => b.kraft * b.r - a.kraft * a.r)) this.licht.blitz(l.x, l.y, l.z, l.r, l.farbe, l.kraft)
    this.beben = Math.max(0, this.beben - echt * 14)
    this.blitz = Math.max(0, this.blitz - echt * 1.8)

    this.renderer.render(this.welt.scene, this.cam)
    this.zeichneLage(s, at, lebend, zeit, bombe, rest, blink)
  }

  // ---------- Symbole und Linien über dem Bild ----------
  private kreis(p: Point, r: number, von = 0, bis = Math.PI * 2, y = 0.5) {
    const g = this.g
    g.beginPath()
    const n = Math.max(8, Math.ceil((36 * (bis - von)) / (Math.PI * 2)))
    for (let k = 0; k <= n; k++) {
      const a = von + ((bis - von) * k) / n
      g.lineTo(...this.px(p.x + Math.cos(a) * r, y, p.y + Math.sin(a) * r))
    }
  }

  private weg3(from: [number, number], pts: Point[], zeit: number, farbe: string, alpha: number) {
    const g = this.g
    g.globalAlpha = alpha
    g.beginPath()
    g.moveTo(...this.px(from[0], 0.6, from[1]))
    for (const p of pts) g.lineTo(...this.px(p.x, 0.6, p.y))
    g.lineJoin = g.lineCap = 'round'
    g.setLineDash([])
    g.strokeStyle = 'rgba(5,8,12,0.55)'
    g.lineWidth = 5
    g.stroke()
    g.setLineDash([7, 6])
    g.lineDashOffset = -zeit * 22
    g.strokeStyle = farbe
    g.lineWidth = 2.4
    g.stroke()
    g.setLineDash([])
    g.globalAlpha = 1
  }

  private ziel(p: Point, zeit: number, farbe: string) {
    const g = this.g
    const r = 7 + Math.sin(zeit * 5)
    g.strokeStyle = farbe
    g.lineWidth = 2
    for (let k = 0; k < 4; k++) {
      const a = zeit * 0.8 + (k * Math.PI) / 2
      this.kreis(p, r, a, a + 1.05)
      g.stroke()
    }
    const [x, y] = this.px(p.x, 0.5, p.y)
    g.fillStyle = farbe
    g.beginPath()
    g.arc(x, y, 2.6, 0, 7)
    g.fill()
  }

  private zeichneLage(s: ViewState, at: Map<string, [number, number]>, lebend: Agent[], zeit: number, bombe: Point | null, rest: number, blink: number) {
    const { live, control } = s
    const { g, w, h } = this
    g.clearRect(0, 0, w, h)
    g.globalAlpha = 1
    g.textAlign = 'center'
    g.textBaseline = 'middle'

    this.rahmen()

    // Vorschau und Befehle
    if (s.drag) {
      const { to, ids } = s.drag
      for (const id of ids) {
        const a = control.own.find((x) => x.p.id === id)
        if (a?.alive) this.weg3(at.get(id)!, walkPath(a, to), zeit, '#FFFFFF', 0.95)
      }
      // Grün heißt: Hier gibt es Deckung
      this.ziel(to, zeit, coverNear(to.x, to.y) ? '#3DDC84' : '#FFFFFF')
    }
    for (const a of control.own) {
      if (!a.alive) continue
      const o = control.orders.get(a.p.id)
      if (o) {
        this.weg3(at.get(a.p.id)!, walkPath(a, o.to), zeit, GOLD, 0.85)
        this.ziel(o.to, zeit, GOLD)
      } else if (a.way.length && (a.manual || s.selected.has(a.p.id) || live.t === 0)) {
        this.weg3(at.get(a.p.id)!, a.way, zeit, OWN, a.manual ? 0.9 : 0.5)
        if (a.manual) this.ziel(a.way[a.way.length - 1], zeit, OWN)
      }
    }
    if (s.aim)
      for (const a of control.own)
        if (a.alive) {
          const [x, y] = at.get(a.p.id)!
          this.kreis({ x, y }, THROW_RANGE)
          g.fillStyle = 'rgba(230,238,250,0.05)'
          g.fill()
          g.strokeStyle = 'rgba(230,238,250,0.25)'
          g.lineWidth = 1
          g.stroke()
        }
    if (control.request) {
      const p = control.request.at
      const k = (zeit * 1.4) % 1
      g.strokeStyle = GOLD
      g.lineWidth = 2.4
      g.globalAlpha = 1 - k
      this.kreis(p, 6 + k * 24)
      g.stroke()
      g.globalAlpha = 1
      this.ziel(p, zeit, GOLD)
    }

    // Schritte und letzte bekannte Positionen
    if (!s.reveal) {
      g.strokeStyle = ENEMY
      g.lineWidth = 1.8
      for (const p of control.steps)
        for (const o of [0, 0.5]) {
          const k = (zeit * 1.1 + o) % 1
          g.globalAlpha = (1 - k) * 0.8
          this.kreis(p, 4 + k * 18)
          g.stroke()
        }
      for (const [id, gh] of control.ghosts) {
        if (control.seen.has(id)) continue
        g.globalAlpha = Math.max(0, 1 - (s.t - gh.t) / GHOST_TIME) * 0.9
        const [x, y] = this.px(gh.x, 8, gh.y)
        this.raute(x, y, 11, 'rgba(8,16,28,0.75)', ENEMY)
        g.fillStyle = ENEMY
        g.font = '800 14px "Barlow Condensed"'
        g.fillText('?', x, y + 0.5)
      }
      g.globalAlpha = 1
    }

    // Bombe
    if (bombe) {
      const [x, y] = this.px(bombe.x, 2, bombe.y)
      g.lineWidth = 2.4
      g.strokeStyle = '#FF5C5C'
      this.kreis(bombe, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * klemm(rest / 40, 0.01, 1))
      g.stroke()
      if (live.defuseProgress > 0) {
        g.strokeStyle = '#3DDC84'
        g.lineWidth = 4
        this.kreis(bombe, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * live.defuseProgress)
        g.stroke()
      }
      g.fillStyle = '#17171B'
      g.strokeStyle = '#FF5C5C'
      g.lineWidth = 1.6
      g.beginPath()
      g.roundRect(x - 7, y - 5, 14, 10, 2)
      g.fill()
      g.stroke()
      g.globalAlpha = 0.4 + blink * 0.6
      g.fillStyle = '#FF5C5C'
      g.beginPath()
      g.arc(x, y, 2.6, 0, 7)
      g.fill()
      g.globalAlpha = 1
    }

    // Leuchtspuren
    this.spuren = this.spuren.filter((t) => (t.leben -= s.dt) > 0)
    g.globalCompositeOperation = 'lighter'
    g.lineCap = 'round'
    for (const t of this.spuren) {
      const al = Math.min(1, t.leben * 7)
      const a = this.px(t.a.x, t.a.y, t.a.z)
      const b = this.px(t.b.x, t.b.y, t.b.z)
      for (const [breit, farbe, k] of [
        [5, t.farbe, 0.25],
        [1.1, '#FFFFFF', 1],
      ] as const) {
        g.globalAlpha = al * k
        g.strokeStyle = farbe
        g.lineWidth = breit
        g.beginPath()
        g.moveTo(...a)
        g.lineTo(...b)
        g.stroke()
      }
    }
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 1

    // Granaten im Flug
    for (const th of control.throws) {
      const q = klemm((s.t - th.start) / (th.land - th.start), 0, 1)
      const x = th.from.x + (th.to.x - th.from.x) * q
      const y = th.from.y + (th.to.y - th.from.y) * q
      g.strokeStyle = 'rgba(255,255,255,0.5)'
      g.lineWidth = 1.2
      this.kreis(th.to, th.kind === 'rauch' ? SMOKE_RADIUS : FLASH_RADIUS)
      g.stroke()
      const [sx, sy] = this.px(x, 8 + Math.sin(q * Math.PI) * 42, y)
      g.fillStyle = th.kind === 'rauch' ? '#B8C0CC' : '#FFFFFF'
      g.beginPath()
      g.arc(sx, sy, 4, 0, 7)
      g.fill()
    }
    for (const sm of control.smokes) {
      g.strokeStyle = 'rgba(255,255,255,0.45)'
      g.lineWidth = 1.4
      this.kreis(sm, SMOKE_RADIUS + 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * klemm((sm.until - s.t) / SMOKE_TIME, 0.01, 1))
      g.stroke()
    }

    // Gefallene
    for (const a of live.agents) {
      if (a.alive) continue
      const [x, y] = this.px(a.x, 3, a.y)
      g.strokeStyle = a.team === control.team ? '#A85A2C' : '#41719F'
      g.lineWidth = 3
      g.beginPath()
      g.moveTo(x - 5, y - 5)
      g.lineTo(x + 5, y + 5)
      g.moveTo(x + 5, y - 5)
      g.lineTo(x - 5, y + 5)
      g.stroke()
    }

    this.spieler(s, at, lebend, zeit)
    if (!s.reveal) {
      for (const a of control.own) if (a.alive && a.inContact && live.t > 0) this.amRand(at.get(a.p.id)!, '#FF5C5C', zeit)
      if (control.request) this.amRand([control.request.at.x, control.request.at.y], GOLD, zeit)
      if (bombe) this.amRand([bombe.x, bombe.y], '#FF5C5C', zeit)
    }

    if (this.blitz > 0) {
      g.fillStyle = `rgba(255,255,255,${this.blitz})`
      g.fillRect(0, 0, w, h)
    }
  }

  /** Pfeil am Bildrand, wenn etwas Wichtiges außerhalb passiert */
  private amRand([mx, mz]: [number, number], farbe: string, zeit: number) {
    const { g, w, h } = this
    const [x, y] = this.px(mx, 6, mz)
    if (x > 0 && y > 0 && x < w && y < h) return
    const [cx, cy] = [w / 2, h / 2]
    const [dx, dy] = [x - cx, y - cy]
    const k = Math.min((cx - 18) / Math.abs(dx || 0.01), (cy - 18) / Math.abs(dy || 0.01))
    g.save()
    g.translate(cx + dx * k, cy + dy * k)
    g.rotate(Math.atan2(dy, dx))
    g.scale(1 + Math.sin(zeit * 7) * 0.1, 1 + Math.sin(zeit * 7) * 0.1)
    g.beginPath()
    for (const [a, b] of [
      [12, 0],
      [-7, -10],
      [-3, 0],
      [-7, 10],
    ])
      g.lineTo(a, b)
    g.closePath()
    g.fillStyle = farbe
    g.strokeStyle = '#0A0A0B'
    g.lineWidth = 2
    g.stroke()
    g.fill()
    g.restore()
  }

  /** Eckwinkel, Höhe und Kompass wie im Bild einer Drohne */
  private rahmen() {
    const { g, w, h } = this
    g.strokeStyle = 'rgba(200,225,250,0.5)'
    g.lineWidth = 1.5
    for (const [x, y, a, b] of [
      [5, 5, 1, 1],
      [w - 5, 5, -1, 1],
      [5, h - 5, 1, -1],
      [w - 5, h - 5, -1, -1],
    ]) {
      g.beginPath()
      g.moveTo(x + a * 16, y)
      g.lineTo(x, y)
      g.lineTo(x, y + b * 16)
      g.stroke()
    }
    const [x, y] = [w - 30, h - 32]
    g.save()
    g.translate(x, y)
    g.rotate(this.ist.yaw)
    g.beginPath()
    g.arc(0, 0, 15, 0, 7)
    g.fillStyle = 'rgba(10,10,11,0.7)'
    g.fill()
    g.stroke()
    g.fillStyle = OWN
    g.beginPath()
    g.moveTo(0, -12)
    g.lineTo(4, 0)
    g.lineTo(-4, 0)
    g.fill()
    g.fillStyle = '#9A9AA2'
    g.beginPath()
    g.moveTo(0, 12)
    g.lineTo(4, 0)
    g.lineTo(-4, 0)
    g.fill()
    g.restore()
    g.textAlign = 'right'
    g.font = '600 12px Barlow'
    g.lineWidth = 3
    g.strokeStyle = 'rgba(8,10,14,0.7)'
    const t = `Höhe ${Math.round((this.cam.position.y * 0.14) / 5) * 5} m`
    g.strokeText(t, x - 24, y)
    g.fillStyle = '#C9C9CF'
    g.fillText(t, x - 24, y)
    g.textAlign = 'center'
  }

  private raute(x: number, y: number, r: number, fuellung: string, rand: string) {
    const g = this.g
    g.beginPath()
    g.moveTo(x, y - r)
    g.lineTo(x + r, y)
    g.lineTo(x, y + r)
    g.lineTo(x - r, y)
    g.closePath()
    g.fillStyle = fuellung
    g.fill()
    g.strokeStyle = rand
    g.lineWidth = 1.8
    g.stroke()
  }

  /** Eigene Leute als Schild, Gegner als Raute, jeweils über der Figur */
  private spieler(s: ViewState, at: Map<string, [number, number]>, lebend: Agent[], zeit: number) {
    const { live, control } = s
    const g = this.g
    const R = 11
    const list = lebend.map((a) => {
      const [x, z] = at.get(a.p.id)!
      const kopf = this.px(x, FIGUR_HOEHE, z)
      return { a, x, z, kopf, sx: kopf[0], sy: kopf[1] - R - 7 }
    })
    for (let pass = 0; pass < 6; pass++)
      for (let i = 0; i < list.length; i++)
        for (let j = i + 1; j < list.length; j++) {
          const [p, q] = [list[i], list[j]]
          const dx = q.sx - p.sx || 0.1 * (i - j)
          const dy = q.sy - p.sy
          const d = Math.hypot(dx, dy) || 0.1
          if (d >= R * 2 + 4) continue
          const m = (R * 2 + 4 - d) / 2
          p.sx -= (dx / d) * m
          p.sy -= (dy / d) * m
          q.sx += (dx / d) * m
          q.sy += (dy / d) * m
        }
    this.symbole.clear()
    const leger = live.planted
      ? null
      : lebend.find((a) => a.side === 'T' && !a.inContact && dist(a.x, a.y, NODES[live.target].x, NODES[live.target].y) < SITE_RADIUS)
    // Hinten zuerst, damit vorn oben liegt
    list.sort((p, q) => p.sy - q.sy)
    for (const { a, x, z, kopf, sx, sy } of list) {
      const eigen = a.team === control.team
      const farbe = eigen ? OWN : ENEMY
      const gew = eigen && s.selected.has(a.p.id)
      this.symbole.set(a.p.id, [sx, sy + 8])
      // Blickrichtung als Keil am Boden
      const f = this.winkel.get(a.p.id) ?? 0
      g.fillStyle = gew ? '#FFFFFF' : farbe
      g.beginPath()
      for (const [d, w] of [
        [13, 0],
        [8, 0.42],
        [8, -0.42],
      ])
        g.lineTo(...this.px(x + Math.cos(f + w) * d, 0.8, z + Math.sin(f + w) * d))
      g.fill()
      if (a === leger && live.plantProgress > 0) {
        g.strokeStyle = GOLD
        g.lineWidth = 3
        this.kreis({ x, y: z }, 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * live.plantProgress)
        g.stroke()
      }
      g.strokeStyle = gew ? '#FFFFFF' : farbe
      g.lineWidth = 1.4
      g.beginPath()
      g.moveTo(kopf[0], kopf[1])
      g.lineTo(sx, sy + R)
      g.stroke()
      const blind = a.blindUntil > s.t
      if (eigen) {
        if (gew) {
          g.strokeStyle = '#FFFFFF'
          g.lineWidth = 2
          const r = R + 4 + Math.sin(zeit * 6)
          for (let k = 0; k < 4; k++) {
            g.save()
            g.translate(sx, sy)
            g.rotate((k * Math.PI) / 2)
            g.beginPath()
            g.moveTo(-r, -r + 6)
            g.lineTo(-r, -r)
            g.lineTo(-r + 6, -r)
            g.stroke()
            g.restore()
          }
        }
        // Schild mit gekappten Ecken
        const c = 4
        g.beginPath()
        for (const [px, py] of [
          [-R + c, -R],
          [R - c, -R],
          [R, -R + c],
          [R, R - c],
          [R - c, R],
          [-R + c, R],
          [-R, R - c],
          [-R, -R + c],
        ])
          g.lineTo(sx + px, sy + py)
        g.closePath()
        g.fillStyle = blind ? '#FFFFFF' : OWN
        g.fill()
        g.strokeStyle = '#0A0A0B'
        g.lineWidth = 1.5
        g.stroke()
      } else this.raute(sx, sy, R + 2, blind ? '#FFFFFF' : ENEMY, '#0A0A0B')
      g.fillStyle = '#0A0A0B'
      g.font = '800 16px "Barlow Condensed"'
      g.fillText(a.p.nick[0].toUpperCase(), sx, sy + 0.8)
      if (a.inContact && live.t > 0 && !live.done) {
        g.fillStyle = `rgba(255,92,92,${0.6 + 0.4 * Math.sin(zeit * 14)})`
        g.beginPath()
        g.arc(sx + R, sy - R, 4, 0, 7)
        g.fill()
      }
      // Leben
      const hp = klemm(a.hp / 100, 0, 1)
      g.fillStyle = 'rgba(8,10,14,0.85)'
      g.fillRect(sx - R, sy + R + 2, R * 2, 4)
      g.fillStyle = !eigen ? ENEMY : hp > 0.6 ? '#3DDC84' : hp > 0.3 ? '#FFB020' : '#FF5C5C'
      g.fillRect(sx - R + 0.5, sy + R + 2.5, (R * 2 - 1) * hp, 3)
    }
    // Namen, wo Platz ist
    const belegt: [number, number, number][] = []
    g.font = '600 11px Barlow'
    g.lineJoin = 'round'
    for (const p of [...list].reverse()) {
      const b = g.measureText(p.a.p.nick).width / 2 + 3
      const y = p.sy - 20
      if (belegt.some(([ox, oy, ob]) => Math.abs(ox - p.sx) < ob + b && Math.abs(oy - y) < 13)) continue
      if (list.some((o) => o !== p && Math.abs(o.sx - p.sx) < b + 11 && Math.abs(o.sy - y) < 17)) continue
      belegt.push([p.sx, y, b])
      g.strokeStyle = 'rgba(8,10,14,0.85)'
      g.lineWidth = 3
      g.strokeText(p.a.p.nick, p.sx, y)
      g.fillStyle = p.a.team === control.team ? '#FFFFFF' : '#B9DCFF'
      g.fillText(p.a.p.nick, p.sx, y)
    }
  }

  destroy() {
    this.beobachter.disconnect()
    for (const f of this.figur.values()) f.dispose()
    for (const f of this.funken) this.weg(f)
    for (const r of this.rauch) r.material.dispose()
    this.figuren.dispose()
    this.welt.dispose()
    this.licht.dispose()
    this.schein.dispose()
    this.puff.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
    this.overlay.remove()
  }
}
