// Sichtflächen für das Licht auf der Karte: Strahlen vom Spieler bis zur nächsten Wand.

import { SMOKE_RADIUS, type Smoke } from '../sim/command'

type Seg = [number, number, number, number]

/** Häuserblöcke und Außenrand: das Gegenstück zu FLOORS in der Simulation */
export const BLOCKS: [number, number, number, number][] = [
  [72, 82, 86, 86],
  [72, 198, 86, 78],
  [200, 82, 86, 194],
]
export const OUTER: [number, number, number, number] = [28, 38, 302, 282]

const rectSegs = ([x, y, w, h]: [number, number, number, number]): Seg[] => [
  [x, y, x + w, y],
  [x + w, y, x + w, y + h],
  [x + w, y + h, x, y + h],
  [x, y + h, x, y],
]
const WALLS: Seg[] = [...BLOCKS, OUTER].flatMap(rectSegs)

const smokeSegs = (s: Smoke): Seg[] => {
  const r = SMOKE_RADIUS - 5
  const pt = (k: number): [number, number] => [s.x + Math.cos((k * Math.PI) / 4) * r, s.y + Math.sin((k * Math.PI) / 4) * r]
  return Array.from({ length: 8 }, (_, k) => [...pt(k), ...pt(k + 1)] as Seg)
}

const norm = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Vieleck der sichtbaren Fläche. half = halber Öffnungswinkel, π für rundum */
export function visionPoly(x: number, y: number, facing: number, half: number, range: number, smokes: Smoke[] = []): number[] {
  const segs = [...WALLS, ...smokes.filter((s) => Math.hypot(s.x - x, s.y - y) > SMOKE_RADIUS).flatMap(smokeSegs)]
  const rel: number[] = []
  const n = Math.ceil((half * 2) / 0.12)
  for (let k = 0; k <= n; k++) rel.push(-half + (2 * half * k) / n)
  for (const s of segs) {
    if (Math.hypot(s[0] - x, s[1] - y) > range * 1.2) continue
    const a = norm(Math.atan2(s[1] - y, s[0] - x) - facing)
    for (const e of [-0.0008, 0.0008]) if (Math.abs(a + e) < half) rel.push(a + e)
  }
  rel.sort((a, b) => a - b)
  const out: number[] = half < Math.PI - 0.01 ? [x, y] : []
  for (const r of rel) {
    const dx = Math.cos(facing + r)
    const dy = Math.sin(facing + r)
    let best = range
    for (const [x1, y1, x2, y2] of segs) {
      const ex = x2 - x1
      const ey = y2 - y1
      const den = dx * ey - dy * ex
      if (Math.abs(den) < 1e-9) continue
      const t = ((x1 - x) * ey - (y1 - y) * ex) / den
      const u = ((x1 - x) * dy - (y1 - y) * dx) / den
      if (t > 0.01 && t < best && u >= -1e-6 && u <= 1 + 1e-6) best = t
    }
    // Das Licht fällt ein Stück auf die Wand, dadurch wirken die Blöcke plastisch
    const d = best < range ? best + 5 : best
    out.push(x + dx * d, y + dy * d)
  }
  return out
}
