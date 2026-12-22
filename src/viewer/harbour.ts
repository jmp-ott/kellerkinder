// Malt den Hafen bei Nacht einmal auf eine Leinwand. Die Karte in der Runde ist dieses Bild plus Licht.

import { FLOORS, MAP_SIZE } from '../sim/map'
import { createRng } from '../sim/rng'
import { BLOCKS, OUTER } from './vision'

const CONTAINER = ['#7a3b2a', '#2f5563', '#4a5a3c', '#6b5a35', '#3c4560', '#5c3440', '#515862']

export function paintHarbour(scale: number): HTMLCanvasElement {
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
  for (let i = 0; i < 420; i++) {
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
  for (let k = 0; k < 15; k++) {
    const p = ox + 8 + k * 20.5
    const q = oy + 6 + k * 19.3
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
  for (const [x, y, w, h] of FLOORS) floor.rect(x, y, w, h)
  g.save()
  g.clip(floor)
  g.fillStyle = '#5c5e66'
  g.fillRect(0, 0, MAP_SIZE, MAP_SIZE)
  // Platten in leicht anderen Tönen
  for (let x = 28; x < 332; x += 22)
    for (let y = 38; y < 322; y += 22) {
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
  for (let i = 0; i < 46; i++) {
    const x = rand(28, 330)
    const y = rand(38, 320)
    const r = rand(5, 20)
    const s = g.createRadialGradient(x, y, 0, x, y, r)
    s.addColorStop(0, `rgba(12,12,16,${rand(0.12, 0.36)})`)
    s.addColorStop(1, 'rgba(12,12,16,0)')
    g.fillStyle = s
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.12)'
    g.fillRect(rand(28, 330), rand(38, 320), 0.7, 0.7)
  }
  g.strokeStyle = 'rgba(14,14,18,0.5)'
  for (let i = 0; i < 26; i++) {
    let x = rand(28, 330)
    let y = rand(38, 320)
    g.lineWidth = rand(0.3, 0.7)
    g.beginPath()
    g.moveTo(x, y)
    for (let k = 0; k < 6; k++) g.lineTo((x += rand(-6, 6)), (y += rand(-6, 6)))
    g.stroke()
  }
  // Pfützen, in denen sich der Himmel spiegelt
  for (const [x, y, w, h] of [
    [182, 236, 13, 6],
    [60, 222, 7, 13],
    [258, 52, 15, 5],
    [312, 196, 6, 14],
    [112, 308, 14, 5],
    [120, 188, 12, 4],
  ]) {
    const p = g.createLinearGradient(x - w, y - h, x + w, y + h)
    p.addColorStop(0, 'rgba(70,110,135,0.75)')
    p.addColorStop(1, 'rgba(18,28,38,0.8)')
    g.fillStyle = p
    g.beginPath()
    g.ellipse(x, y, w, h, 0.2, 0, 7)
    g.fill()
  }
  // Fahrbahnmarkierung
  g.strokeStyle = 'rgba(235,225,190,0.28)'
  g.lineWidth = 1.2
  g.setLineDash([9, 8])
  g.beginPath()
  g.moveTo(179, 90)
  g.lineTo(179, 268)
  g.moveTo(150, 298)
  g.lineTo(212, 298)
  g.moveTo(308, 100)
  g.lineTo(308, 215)
  g.moveTo(50, 142)
  g.lineTo(50, 262)
  g.moveTo(146, 60)
  g.lineTo(280, 60)
  g.stroke()
  g.setLineDash([])

  // Bombenplätze: Warnstreifen und großer Buchstabe auf dem Boden
  for (const [x, y, letter, cx, cy] of [
    [30, 40, 'A', 62, 63],
    [218, 278, 'B', 292, 299],
  ] as [number, number, string, number, number][]) {
    const w = letter === 'A' ? 108 : 110
    const h = 40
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
    g.arc(cx, cy, 16.5, 0, 7)
    g.stroke()
    g.fillStyle = 'rgba(255,240,220,0.82)'
    g.font = '800 27px "Barlow Condensed"'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(letter, cx, cy + 1.5)
  }
  g.restore()

  // Schlagschatten der Blöcke
  g.save()
  g.clip(floor)
  g.shadowColor = 'rgba(0,0,0,0.95)'
  g.shadowBlur = 9 * scale
  g.shadowOffsetX = 5 * scale
  g.shadowOffsetY = 6 * scale
  g.fillStyle = '#000'
  for (const [x, y, w, h] of BLOCKS) g.fillRect(x, y, w, h)
  g.restore()

  // Containerstapel als Wände
  for (const [bx, by, bw, bh] of BLOCKS) {
    g.fillStyle = '#0d0d10'
    g.fillRect(bx, by, bw, bh)
    const tall = bh > bw * 1.4
    const cw = tall ? bw / 4 : bw
    const rows = tall ? 4 : 5
    const ch = tall ? bh / 4 : bh / rows
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < (tall ? 4 : 2); k++) {
        const w = tall ? cw : bw / 2
        const x = bx + k * w
        const y = by + r * ch
        crate(g, x + 0.8, y + 0.8, w - 1.6, ch - 1.6, CONTAINER[rng.int(0, CONTAINER.length - 1)], !tall, rand)
      }
    g.strokeStyle = 'rgba(255,255,255,0.22)'
    g.lineWidth = 0.8
    g.beginPath()
    g.moveTo(bx, by + bh)
    g.lineTo(bx, by)
    g.lineTo(bx + bw, by)
    g.stroke()
  }

  // Portalkran über dem oberen Block
  g.save()
  g.shadowColor = 'rgba(0,0,0,0.8)'
  g.shadowBlur = 5 * scale
  g.shadowOffsetX = 5 * scale
  g.shadowOffsetY = 7 * scale
  g.strokeStyle = '#c98a1f'
  g.lineWidth = 2.6
  g.strokeRect(84, 98, 62, 13)
  g.lineWidth = 1
  g.beginPath()
  for (let x = 84; x < 146; x += 7.75) {
    g.moveTo(x, 98)
    g.lineTo(x + 7.75, 111)
    g.moveTo(x + 7.75, 98)
    g.lineTo(x, 111)
  }
  g.stroke()
  g.fillStyle = '#e0a02c'
  g.fillRect(108, 94, 15, 21)
  g.restore()
  g.fillStyle = '#2a2014'
  g.fillRect(111, 98, 9, 6)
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
