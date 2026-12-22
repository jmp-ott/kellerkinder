// Malt den Hafen bei Nacht einmal auf eine Leinwand. Die Karte in der Runde ist dieses Bild plus Licht.

import { HALLE, MAP_SIZE, NODES, OBSTACLES, OUTER, type Rect } from '../sim/map'
import { createRng } from '../sim/rng'

const CONTAINER = ['#7a3b2a', '#2f5563', '#4a5a3c', '#6b5a35', '#3c4560', '#5c3440', '#515862']

/** nurBoden lässt weg, was die 3D-Ansicht selbst aufbaut */
export function paintHarbour(scale: number, nurBoden = false): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = Math.round(MAP_SIZE * scale)
  const g = c.getContext('2d')!
  g.scale(scale, scale)
  const rng = createRng(4711)
  const rand = (a: number, b: number) => rng.range(a, b)

  // Wasser
  const water = g.createLinearGradient(0, 0, MAP_SIZE, MAP_SIZE)
  water.addColorStop(0, '#0d2430')
  water.addColorStop(0.5, '#0a1a26')
  water.addColorStop(1, '#0c212c')
  g.fillStyle = water
  g.fillRect(0, 0, MAP_SIZE, MAP_SIZE)
  for (let i = 0; i < 1200; i++) {
    const x = rand(0, MAP_SIZE)
    const y = rand(0, MAP_SIZE)
    const w = rand(3, 13)
    g.strokeStyle = `rgba(120,190,210,${rand(0.04, 0.2)})`
    g.lineWidth = rand(0.3, 0.8)
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + w / 2, y + rand(-1.4, 1.4), x + w, y)
    g.stroke()
  }

  // Kaimauer
  const [ox, oy, ow, oh] = OUTER
  g.save()
  g.shadowColor = 'rgba(0,0,0,0.9)'
  g.shadowBlur = 10 * scale
  g.fillStyle = '#17181c'
  g.beginPath()
  g.roundRect(ox - 8, oy - 8, ow + 16, oh + 16, 5)
  g.fill()
  g.restore()
  g.strokeStyle = '#4b4d55'
  g.lineWidth = 1
  g.beginPath()
  g.roundRect(ox - 7.5, oy - 7.5, ow + 15, oh + 15, 5)
  g.stroke()
  // Poller und Fender
  for (let k = 0; k < 28; k++) {
    const p = ox + 8 + k * 22.3
    const q = oy + 6 + k * 20.3
    for (const [x, y] of [
      [p, oy - 8],
      [p, oy + oh + 8],
      [ox - 8, q],
      [ox + ow + 8, q],
    ]) {
      g.fillStyle = '#0b0b0d'
      g.beginPath()
      g.arc(x, y, 2.3, 0, 7)
      g.fill()
      g.fillStyle = '#6a6c74'
      g.beginPath()
      g.arc(x - 0.5, y - 0.5, 0.9, 0, 7)
      g.fill()
    }
  }

  // Beton
  const floor = new Path2D()
  floor.rect(...OUTER)
  g.save()
  g.clip(floor)
  g.fillStyle = '#5c5e66'
  g.fillRect(0, 0, MAP_SIZE, MAP_SIZE)
  // Platten in leicht anderen Tönen
  for (let x = ox; x < ox + ow; x += 22)
    for (let y = oy; y < oy + oh; y += 22) {
      const v = rand(-0.07, 0.07)
      g.fillStyle = v > 0 ? `rgba(255,250,240,${v})` : `rgba(0,0,10,${-v * 1.6})`
      g.fillRect(x, y, 22, 22)
      g.strokeStyle = 'rgba(15,16,20,0.45)'
      g.lineWidth = 0.6
      g.strokeRect(x, y, 22, 22)
      g.strokeStyle = 'rgba(255,255,255,0.05)'
      g.strokeRect(x + 0.7, y + 0.7, 22, 22)
    }
  // Flecken, Risse, Körnung
  for (let i = 0; i < 170; i++) {
    const x = rand(ox, ox + ow)
    const y = rand(oy, oy + oh)
    const r = rand(5, 20)
    const s = g.createRadialGradient(x, y, 0, x, y, r)
    s.addColorStop(0, `rgba(12,12,16,${rand(0.12, 0.36)})`)
    s.addColorStop(1, 'rgba(12,12,16,0)')
    g.fillStyle = s
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < 34000; i++) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.12)'
    g.fillRect(rand(ox, ox + ow), rand(oy, oy + oh), 0.7, 0.7)
  }
  g.strokeStyle = 'rgba(14,14,18,0.5)'
  for (let i = 0; i < 90; i++) {
    let x = rand(ox, ox + ow)
    let y = rand(oy, oy + oh)
    g.lineWidth = rand(0.3, 0.7)
    g.beginPath()
    g.moveTo(x, y)
    for (let k = 0; k < 6; k++) g.lineTo((x += rand(-6, 6)), (y += rand(-6, 6)))
    g.stroke()
  }
  // Pfützen, in denen sich der Himmel spiegelt
  if (!nurBoden)
    for (const [x, y, w, h] of [
    [188, 270, 7, 16],
      [54, 380, 7, 15],
      [326, 270, 9, 17],
      [250, 325, 18, 6],
      [440, 64, 20, 6],
      [618, 260, 7, 18],
      [160, 575, 20, 7],
      [330, 520, 8, 15],
      [590, 470, 16, 6],
      [522, 250, 7, 14],
      ]) {
    const p = g.createLinearGradient(x - w, y - h, x + w, y + h)
    p.addColorStop(0, 'rgba(70,110,135,0.75)')
    p.addColorStop(1, 'rgba(18,28,38,0.8)')
    g.fillStyle = p
    g.beginPath()
    g.ellipse(x, y, w, h, 0.2, 0, 7)
    g.fill()
  }
  // Gleise: Schotter, Schwellen, Schienen
  for (const [x, bis] of [
    [522, 440],
    [560, 440],
  ]) {
    g.fillStyle = 'rgba(38,34,32,0.75)'
    g.fillRect(x - 12, oy, 24, bis - oy)
    g.fillStyle = 'rgba(92,74,58,0.75)'
    for (let y = oy + 3; y < bis - 4; y += 8) g.fillRect(x - 10.5, y, 21, 3.4)
    for (const d of [-6.5, 6.5]) {
      g.fillStyle = 'rgba(8,8,11,0.7)'
      g.fillRect(x + d - 1.4, oy, 2.8, bis - oy)
      g.fillStyle = 'rgba(176,182,196,0.75)'
      g.fillRect(x + d - 0.6, oy, 1.2, bis - oy)
    }
    // Prellbock
    g.fillStyle = '#c8501f'
    g.fillRect(x - 10, bis - 3, 20, 4)
  }
  // Fahrbahnmarkierung
  g.strokeStyle = 'rgba(235,225,190,0.3)'
  g.lineWidth = 1.5
  g.setLineDash([12, 11])
  g.beginPath()
  for (const [x1, y1, x2, y2] of [
    [188, 190, 188, 560],
    [326, 50, 326, 590],
    [60, 210, 60, 560],
    [70, 322, 345, 322],
    [180, 457, 320, 457],
    [90, 577, 500, 577],
    [170, 62, 600, 62],
    [200, 197, 500, 197],
    [618, 120, 618, 440],
    [400, 430, 505, 430],
  ]) {
    g.moveTo(x1, y1)
    g.lineTo(x2, y2)
  }
  g.stroke()
  g.setLineDash([])

  // Hallenboden: glatter und wärmer, mit Fahrspur
  {
    const [x, y, w, h] = HALLE
    g.fillStyle = '#4b4741'
    g.fillRect(x, y, w, h)
    for (let k = 0; k < 9; k++) {
      g.fillStyle = k % 2 ? 'rgba(255,235,200,0.05)' : 'rgba(0,0,0,0.12)'
      g.fillRect(x, y + (k * h) / 9, w, h / 9)
    }
    g.strokeStyle = 'rgba(240,190,60,0.5)'
    g.lineWidth = 1.4
    g.beginPath()
    for (const o of [-11, 11]) {
      g.moveTo(x + 7, 320 + o)
      g.lineTo(x + w - 7, 320 + o)
      g.moveTo(428 + o, y + 7)
      g.lineTo(428 + o, 258)
      g.moveTo(458 + o, 332)
      g.lineTo(458 + o, y + h - 7)
    }
    g.stroke()
    for (let i = 0; i < 24; i++) {
      const px = rand(x + 10, x + w - 10)
      const py = rand(y + 10, y + h - 10)
      const r = rand(4, 11)
      const o = g.createRadialGradient(px, py, 0, px, py, r)
      o.addColorStop(0, 'rgba(10,8,6,0.5)')
      o.addColorStop(1, 'rgba(10,8,6,0)')
      g.fillStyle = o
      g.fillRect(px - r, py - r, r * 2, r * 2)
    }
  }
  // Schwellen in den Toren
  const x0 = HALLE[0]
  for (const [x, y, w, h] of [
    [x0, 302, 7, 36],
    [x0 + 141, 302, 7, 36],
    [410, HALLE[1], 36, 7],
    [440, HALLE[1] + HALLE[3] - 7, 36, 7],
  ] as Rect[]) {
    g.save()
    g.beginPath()
    g.rect(x, y, w, h)
    g.clip()
    g.fillStyle = '#17150f'
    g.fillRect(x, y, w, h)
    g.strokeStyle = 'rgba(240,180,40,0.7)'
    g.lineWidth = 2
    for (let k = -40; k < 60; k += 6) {
      g.beginPath()
      g.moveTo(x + k, y + 40)
      g.lineTo(x + k + 40, y)
      g.stroke()
    }
    g.restore()
  }

  // Bombenplätze: Warnstreifen und großer Buchstabe auf dem Boden
  for (const letter of ['A', 'B'] as const) {
    const { x: cx, y: cy } = NODES[letter]
    const w = 92
    const h = 80
    const x = cx - w / 2
    const y = cy - h / 2
    g.fillStyle = 'rgba(255,107,26,0.14)'
    g.fillRect(x, y, w, h)
    g.save()
    g.beginPath()
    g.rect(x, y, w, h)
    g.rect(x + 3.5, y + 3.5, w - 7, h - 7)
    g.clip('evenodd')
    g.fillStyle = 'rgba(20,16,12,0.85)'
    g.fillRect(x, y, w, h)
    g.strokeStyle = 'rgba(255,168,38,0.85)'
    g.lineWidth = 3
    for (let k = -h; k < w + h; k += 8) {
      g.beginPath()
      g.moveTo(x + k, y + h + 2)
      g.lineTo(x + k + h, y - 2)
      g.stroke()
    }
    g.restore()
    g.strokeStyle = 'rgba(255,240,220,0.7)'
    g.lineWidth = 1.4
    g.beginPath()
    g.arc(cx, cy, 25, 0, 7)
    g.stroke()
    g.fillStyle = 'rgba(255,240,220,0.82)'
    g.font = '800 42px "Barlow Condensed"'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(letter, cx, cy + 2.4)
  }
  g.restore()

  if (nurBoden) return c

  // Schlagschatten: Hohes wirft lange, Niedriges kurze
  g.save()
  g.clip(floor)
  g.fillStyle = '#000'
  for (const { rect, hoch } of OBSTACLES) {
    g.shadowColor = `rgba(0,0,0,${hoch ? 0.95 : 0.8})`
    g.shadowBlur = (hoch ? 9 : 4) * scale
    g.shadowOffsetX = (hoch ? 5 : 2) * scale
    g.shadowOffsetY = (hoch ? 6 : 2.5) * scale
    g.fillRect(...rect)
  }
  g.restore()

  for (const { rect, art } of OBSTACLES) {
    const [x, y, w, h] = rect
    if (art === 'container') stack(g, rect, rng, rand)
    else if (art === 'hallenwand') {
      g.fillStyle = '#6e6a64'
      g.fillRect(x, y, w, h)
      g.fillStyle = 'rgba(255,255,255,0.22)'
      g.fillRect(x, y, w, 1.1)
      g.fillRect(x, y, 1.1, h)
      g.fillStyle = 'rgba(0,0,0,0.4)'
      g.fillRect(x, y + h - 1.3, w, 1.3)
      g.fillRect(x + w - 1.3, y, 1.3, h)
    } else if (art === 'regal') {
      g.fillStyle = '#23262c'
      g.fillRect(x, y, w, h)
      for (let k = 0; k < Math.floor(w / 7); k++) {
        g.fillStyle = ['#8a6a3f', '#a07c4a', '#5d6f7d', '#7a5a34'][rng.int(0, 3)]
        g.fillRect(x + 1.4 + k * 7, y + rand(1, 2), 5.4, h - 3.4)
        g.fillStyle = 'rgba(255,255,255,0.18)'
        g.fillRect(x + 1.4 + k * 7, y + 2, 5.4, 1)
      }
      g.strokeStyle = '#d9722a'
      g.lineWidth = 1.2
      g.strokeRect(x + 0.6, y + 0.6, w - 1.2, h - 1.2)
    } else if (art === 'stapel') crates(g, rect, '#6d5234', true)
    else if (art === 'kisten') crates(g, rect, '#94713f', false)
    else if (art === 'beton') barrier(g, rect)
    else if (art === 'waggon') wagon(g, rect)
    else if (art === 'buero') office(g, rect)
    else forklift(g, rect)
  }

  return c
}

/** Ein Container von oben mit Rippen, Licht von links oben */
function crate(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, wide: boolean, rand: (a: number, b: number) => number) {
  g.fillStyle = color
  g.fillRect(x, y, w, h)
  const len = wide ? w : h
  for (let d = 1.6; d < len; d += 3.1) {
    g.fillStyle = 'rgba(0,0,0,0.28)'
    if (wide) g.fillRect(x + d, y + 1, 1.2, h - 2)
    else g.fillRect(x + 1, y + d, w - 2, 1.2)
    g.fillStyle = 'rgba(255,255,255,0.09)'
    if (wide) g.fillRect(x + d + 1.2, y + 1, 0.6, h - 2)
    else g.fillRect(x + 1, y + d + 1.2, w - 2, 0.6)
  }
  const sh = g.createLinearGradient(x, y, x + w, y + h)
  sh.addColorStop(0, 'rgba(255,255,255,0.16)')
  sh.addColorStop(0.5, 'rgba(0,0,0,0)')
  sh.addColorStop(1, 'rgba(0,0,0,0.4)')
  g.fillStyle = sh
  g.fillRect(x, y, w, h)
  for (let i = 0; i < 4; i++) {
    g.fillStyle = `rgba(50,24,12,${rand(0.15, 0.4)})`
    g.fillRect(x + rand(0, w - 5), y + rand(0, h - 3), rand(2, 6), rand(1, 3))
  }
  g.strokeStyle = 'rgba(0,0,0,0.6)'
  g.lineWidth = 0.8
  g.strokeRect(x, y, w, h)
}

type Rand = (a: number, b: number) => number

/** Ein Block aus Containern, die längs zur langen Seite stehen */
function stack(g: CanvasRenderingContext2D, [bx, by, bw, bh]: Rect, rng: ReturnType<typeof createRng>, rand: Rand) {
  g.fillStyle = '#0d0d10'
  g.fillRect(bx, by, bw, bh)
  const wide = bw > bh
  const cols = Math.max(1, Math.round(bw / (wide ? 40 : 17)))
  const rows = Math.max(1, Math.round(bh / (wide ? 15 : 38)))
  const w = bw / cols
  const h = bh / rows
  for (let r = 0; r < rows; r++)
    for (let k = 0; k < cols; k++) crate(g, bx + k * w + 0.7, by + r * h + 0.7, w - 1.4, h - 1.4, CONTAINER[rng.int(0, CONTAINER.length - 1)], wide, rand)
  g.strokeStyle = 'rgba(255,255,255,0.22)'
  g.lineWidth = 0.8
  g.beginPath()
  g.moveTo(bx, by + bh)
  g.lineTo(bx, by)
  g.lineTo(bx + bw, by)
  g.stroke()
}

/** Holzkisten, hoch gestapelt oder nur brusthoch */
function crates(g: CanvasRenderingContext2D, [x, y, w, h]: Rect, color: string, tall: boolean) {
  const cw = w / 2
  const ch = h / 2
  for (let i = 0; i < 4; i++) {
    const cx = x + (i % 2) * cw
    const cy = y + (i > 1 ? ch : 0)
    g.fillStyle = color
    g.fillRect(cx, cy, cw, ch)
    g.fillStyle = `rgba(0,0,0,${[0, 0.14, 0.2, 0.08][i]})`
    g.fillRect(cx, cy, cw, ch)
    g.strokeStyle = 'rgba(30,18,8,0.8)'
    g.lineWidth = 0.7
    g.strokeRect(cx + 0.4, cy + 0.4, cw - 0.8, ch - 0.8)
    g.beginPath()
    g.moveTo(cx + 1, cy + 1)
    g.lineTo(cx + cw - 1, cy + ch - 1)
    g.stroke()
    g.fillStyle = 'rgba(255,240,210,0.22)'
    g.fillRect(cx + 0.8, cy + 0.8, cw - 1.6, 0.8)
  }
  if (!tall) return
  // Oberste Lage: kleiner und heller, dadurch wirkt der Stapel hoch
  g.fillStyle = '#87683f'
  g.fillRect(x + w * 0.18, y + h * 0.12, w * 0.6, h * 0.62)
  g.strokeStyle = 'rgba(30,18,8,0.9)'
  g.strokeRect(x + w * 0.18, y + h * 0.12, w * 0.6, h * 0.62)
}

/** Betonsperre mit Warnstreifen auf der Oberkante */
function barrier(g: CanvasRenderingContext2D, [x, y, w, h]: Rect) {
  const wide = w > h
  g.fillStyle = '#8d9098'
  g.fillRect(x, y, w, h)
  g.fillStyle = 'rgba(0,0,0,0.3)'
  if (wide) g.fillRect(x, y + h * 0.68, w, h * 0.32)
  else g.fillRect(x + w * 0.68, y, w * 0.32, h)
  const n = 4
  for (let k = 0; k < n; k++) {
    g.fillStyle = k % 2 ? '#f1ece2' : '#e0561f'
    if (wide) g.fillRect(x + 0.8 + (k * (w - 1.6)) / n, y + h * 0.3, (w - 1.6) / n, h * 0.34)
    else g.fillRect(x + w * 0.3, y + 0.8 + (k * (h - 1.6)) / n, w * 0.34, (h - 1.6) / n)
  }
  g.strokeStyle = 'rgba(0,0,0,0.55)'
  g.lineWidth = 0.7
  g.strokeRect(x, y, w, h)
}

function forklift(g: CanvasRenderingContext2D, [x, y, w, h]: Rect) {
  g.fillStyle = '#9aa0aa'
  g.fillRect(x + w * 0.22, y, w * 0.12, h * 0.36)
  g.fillRect(x + w * 0.66, y, w * 0.12, h * 0.36)
  g.fillStyle = '#101013'
  for (const [a, b] of [
    [0, 0.38],
    [0.84, 0.38],
    [0, 0.76],
    [0.84, 0.76],
  ])
    g.fillRect(x + w * a, y + h * b, w * 0.16, h * 0.2)
  g.fillStyle = '#e8a51d'
  g.beginPath()
  g.roundRect(x + w * 0.1, y + h * 0.3, w * 0.8, h * 0.7, 2)
  g.fill()
  g.fillStyle = '#1d1a14'
  g.beginPath()
  g.roundRect(x + w * 0.24, y + h * 0.42, w * 0.52, h * 0.34, 1.5)
  g.fill()
  g.fillStyle = 'rgba(255,255,255,0.3)'
  g.fillRect(x + w * 0.14, y + h * 0.32, w * 0.72, 0.8)
}

/** Güterwagen von oben, mit hellem Laufsteg */
function wagon(g: CanvasRenderingContext2D, [x, y, w, h]: Rect) {
  const n = Math.max(1, Math.round(h / 42))
  for (let i = 0; i < n; i++) {
    const y0 = y + (i * h) / n + 1.5
    const l = h / n - 3
    g.fillStyle = i % 2 ? '#4a5f4b' : '#7d3a2c'
    g.fillRect(x, y0, w, l)
    g.fillStyle = 'rgba(0,0,0,0.28)'
    for (let d = 3; d < l; d += 5) g.fillRect(x, y0 + d, w, 1.2)
    g.fillStyle = '#9aa1ab'
    g.fillRect(x + w / 2 - 2.5, y0 + 1, 5, l - 2)
    g.strokeStyle = 'rgba(0,0,0,0.6)'
    g.lineWidth = 1
    g.strokeRect(x, y0, w, l)
  }
}

/** Dach der Hafenverwaltung */
function office(g: CanvasRenderingContext2D, [x, y, w, h]: Rect) {
  g.fillStyle = '#9298a2'
  g.fillRect(x, y, w, h)
  g.fillStyle = '#5a5f68'
  g.fillRect(x + 3, y + 3, w - 6, h - 6)
  for (const [a, b, c, d] of [
    [0.12, 0.2, 17, 13],
    [0.12, 0.54, 17, 13],
    [0.44, 0.2, 17, 13],
    [0.62, 0.5, 26, 24],
  ]) {
    g.fillStyle = 'rgba(0,0,0,0.4)'
    g.fillRect(x + a * w + 2, y + b * h + 3, c, d)
    g.fillStyle = '#aab0b9'
    g.fillRect(x + a * w, y + b * h, c, d)
  }
}
