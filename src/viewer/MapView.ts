// Zeichnet die Map Hafen und die Spieler mit PixiJS. Simuliert nichts.

import { Application, Container, Graphics, Text } from 'pixi.js'
import { MAP_SIZE } from '../sim/map'
import type { FrameState } from './playback'

export const COLORS = {
  bg: 0x111113,
  floor: 0x1d1d21,
  own: 0xff6b1a,
  enemy: 0x4da3ff,
  dark: 0x0a0a0b,
  label: 0x8a8a92,
  dead: 0x6e6e76,
  ring: 0xffc53d,
  bomb: 0xff5c5c,
}

export interface Shot {
  from: [number, number]
  to: [number, number]
  /** 1 = gerade gefallen, 0 = verblasst */
  alpha: number
  own: boolean
}

export interface MapState {
  frame: FrameState
  /** Anfangsbuchstaben, erst eigenes Team (0 bis 4), dann Gegner */
  letters: string[]
  /** Laufwege der letzten Sekunden pro Spieler */
  trails: [number, number][][]
  shots: Shot[]
  clutch: number | null
  /** Zeit seit dem Legen der Bombe, zum Blinken */
  bombBlink: number
}

const R = 10

/** Gestrichelte Linie, weil PixiJS keine eigenen Striche kennt */
function dashedRect(g: Graphics, x: number, y: number, w: number, h: number, dash = 4, gap = 4) {
  const line = (x1: number, y1: number, x2: number, y2: number) => {
    const len = Math.hypot(x2 - x1, y2 - y1)
    for (let d = 0; d < len; d += dash + gap) {
      const e = Math.min(len, d + dash)
      g.moveTo(x1 + ((x2 - x1) * d) / len, y1 + ((y2 - y1) * d) / len)
      g.lineTo(x1 + ((x2 - x1) * e) / len, y1 + ((y2 - y1) * e) / len)
    }
  }
  line(x, y, x + w, y)
  line(x + w, y, x + w, y + h)
  line(x + w, y + h, x, y + h)
  line(x, y + h, x, y)
}

export class MapView {
  private app = new Application()
  private root = new Container()
  private dyn = new Graphics()
  private dots = new Graphics()
  private letters: Text[] = []
  private alive = true
  readonly ready: Promise<void>

  constructor(parent: HTMLElement, size: number) {
    this.ready = this.init(parent, size)
  }

  private async init(parent: HTMLElement, size: number) {
    await document.fonts.load('700 10px Barlow').catch(() => {})
    await this.app.init({
      width: size,
      height: size,
      backgroundAlpha: 0,
      antialias: true,
      resolution: Math.min(3, window.devicePixelRatio || 1),
      autoDensity: true,
    })
    if (!this.alive) {
      this.app.destroy(true)
      return
    }
    parent.appendChild(this.app.canvas)
    this.app.canvas.style.display = 'block'
    this.app.canvas.style.borderRadius = '12px'
    this.root.scale.set(size / MAP_SIZE)
    this.app.stage.addChild(this.root)
    this.drawStatic()
    this.root.addChild(this.dots, this.dyn)
    for (let i = 0; i < 10; i++) {
      const t = new Text({ text: '', style: { fontFamily: 'Barlow', fontSize: 10, fontWeight: '700', fill: COLORS.dark } })
      t.anchor.set(0.5)
      t.resolution = 3
      this.letters.push(t)
      this.root.addChild(t)
    }
  }

  private drawStatic() {
    const g = new Graphics()
    g.roundRect(0, 0, MAP_SIZE, MAP_SIZE, 12).fill(COLORS.bg)
    for (const [x, y, w, h] of [
      [28, 38, 302, 44],
      [28, 276, 302, 44],
      [28, 38, 44, 282],
      [286, 38, 44, 282],
      [158, 38, 42, 282],
      [72, 168, 86, 30],
    ])
      g.roundRect(x, y, w, h, 4).fill(COLORS.floor)
    for (const [x, y] of [
      [28, 38],
      [218, 228],
    ]) {
      g.roundRect(x, y, 112, 92, 6).fill({ color: COLORS.own, alpha: 0.08 })
      dashedRect(g, x, y, 112, 92)
      g.stroke({ width: 1, color: COLORS.own, alpha: 0.35 })
    }
    this.root.addChild(g)

    const label = (text: string, x: number, y: number, size = 11, color = COLORS.label, alpha = 1, family = 'Barlow') => {
      const t = new Text({ text, style: { fontFamily: family, fontSize: size, fontWeight: family === 'Barlow' ? '600' : '800', fill: color } })
      t.alpha = alpha
      t.resolution = 3
      t.position.set(x, y - size)
      this.root.addChild(t)
    }
    label('KRAN', 40, 30)
    label('MITTE', 166, 30)
    label('CT-START', 282, 30)
    label('T-START', 34, 344)
    label('LAGERHALLEN', 252, 344)
    label('A', 118, 124, 30, COLORS.own, 0.55, 'Barlow Condensed')
    label('B', 228, 260, 30, COLORS.own, 0.55, 'Barlow Condensed')
  }

  render(s: MapState) {
    if (!this.letters.length) return
    const g = this.dyn
    const d = this.dots
    g.clear()
    d.clear()

    // Laufwege als Punktspur
    s.trails.forEach((trail, i) => {
      if (!trail.length) return
      const color = i < 5 ? COLORS.own : COLORS.enemy
      let acc = 0
      for (let k = 1; k < trail.length; k++) {
        const [x1, y1] = trail[k - 1]
        const [x2, y2] = trail[k]
        const len = Math.hypot(x2 - x1, y2 - y1)
        for (let t = acc; t < len; t += 8) d.circle(x1 + ((x2 - x1) * t) / len, y1 + ((y2 - y1) * t) / len, 1.1)
        acc = (acc - len) % 8
        if (acc < 0) acc += 8
      }
      d.fill({ color, alpha: 0.55 })
    })

    // Schüsse
    for (const sh of s.shots) {
      g.moveTo(sh.from[0], sh.from[1]).lineTo(sh.to[0], sh.to[1])
      g.stroke({ width: 1.6, color: sh.own ? COLORS.own : COLORS.enemy, alpha: 0.85 * sh.alpha })
    }

    // Bombe
    if (s.frame.bomb) {
      const [bx, by] = s.frame.bomb
      const pulse = 0.5 + 0.5 * Math.sin(s.bombBlink * 6)
      g.circle(bx, by, 9 + pulse * 4).fill({ color: COLORS.bomb, alpha: 0.18 + pulse * 0.12 })
      g.roundRect(bx - 4, by - 4, 8, 8, 2).fill(COLORS.bomb)
    }

    // Punkte, die sich überdecken, für die Anzeige leicht auseinanderschieben
    const pts = s.frame.p.map(([x, y, hp]) => [x, y, hp] as [number, number, number])
    for (let pass = 0; pass < 3; pass++)
      for (let i = 0; i < pts.length; i++)
        for (let j = i + 1; j < pts.length; j++) {
          if (pts[i][2] <= 0 || pts[j][2] <= 0) continue
          const dx = pts[j][0] - pts[i][0]
          const dy = pts[j][1] - pts[i][1]
          const d = Math.hypot(dx, dy) || 0.01
          const min = R * 1.9
          if (d >= min) continue
          const push = (min - d) / 2
          const ux = d > 0.01 ? dx / d : 1
          const uy = d > 0.01 ? dy / d : 0
          pts[i][0] -= ux * push
          pts[i][1] -= uy * push
          pts[j][0] += ux * push
          pts[j][1] += uy * push
        }

    // Gefallene als Kreuz, Lebende als Punkt mit Anfangsbuchstaben
    pts.forEach(([x, y, hp], i) => {
      const txt = this.letters[i]
      if (hp <= 0) {
        g.moveTo(x - 5, y - 5).lineTo(x + 5, y + 5).moveTo(x + 5, y - 5).lineTo(x - 5, y + 5)
        g.stroke({ width: 2.4, color: COLORS.dead, cap: 'round' })
        txt.visible = false
        return
      }
      g.circle(x, y, R).fill(i < 5 ? COLORS.own : COLORS.enemy).stroke({ width: 2, color: COLORS.dark })
      if (s.clutch === i) g.circle(x, y, R + 5).stroke({ width: 2, color: COLORS.ring })
      txt.visible = true
      txt.text = s.letters[i]
      txt.position.set(x, y + 0.5)
    })
  }

  destroy() {
    this.alive = false
    if (this.letters.length) this.app.destroy(true, { children: true })
  }
}
