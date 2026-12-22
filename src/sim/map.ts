// Map Hafen als Netz aus Bereichen. Koordinaten wie im Entwurf 4-Match (358 x 358).
// A oben links (Kran), B unten rechts (Lagerhallen), T-Start unten links, CT-Start oben rechts.

import type { Site } from './types'

export const MAP_SIZE = 358

export interface MapNode {
  id: string
  name: string
  x: number
  y: number
}

const list: MapNode[] = [
  { id: 'TS', name: 'T-Start', x: 44, y: 296 },
  { id: 'TL', name: 'Kaimauer', x: 46, y: 183 },
  { id: 'AL', name: 'Kranaufgang', x: 57, y: 130 },
  { id: 'A', name: 'Kran', x: 58, y: 61 },
  { id: 'TB', name: 'Lagerweg', x: 106, y: 296 },
  { id: 'LA', name: 'Hinterhof', x: 106, y: 238 },
  { id: 'LV', name: 'Container', x: 106, y: 183 },
  { id: 'LO', name: 'Container', x: 118, y: 183 },
  { id: 'AG', name: 'Containergasse', x: 118, y: 96 },
  { id: 'AX', name: 'Kran', x: 116, y: 61 },
  { id: 'AE', name: 'Kranbrücke', x: 142, y: 61 },
  { id: 'MT', name: 'Brücke', x: 176, y: 62 },
  { id: 'MN', name: 'Mitte', x: 185, y: 120 },
  { id: 'M', name: 'Mitte', x: 176, y: 183 },
  { id: 'MS', name: 'Mitte', x: 167, y: 236 },
  { id: 'MB', name: 'Unterführung', x: 176, y: 288 },
  { id: 'TC', name: 'Oberer Gang', x: 240, y: 62 },
  { id: 'CT', name: 'CT-Start', x: 308, y: 60 },
  { id: 'RC', name: 'Rechter Gang', x: 303, y: 150 },
  { id: 'RM', name: 'Rechter Gang', x: 299, y: 191 },
  { id: 'BR', name: 'Hallentor', x: 314, y: 238 },
  { id: 'HW', name: 'Lagerhaus', x: 220, y: 184 },
  { id: 'HN', name: 'Lagerhaus', x: 220, y: 150 },
  { id: 'HE', name: 'Lagerhaus', x: 262, y: 150 },
  { id: 'HS', name: 'Lagerhaus', x: 244, y: 222 },
  { id: 'BN', name: 'Hallenrampe', x: 244, y: 264 },
  { id: 'BE', name: 'Hallengang', x: 228, y: 290 },
  { id: 'BX', name: 'Hallengang', x: 244, y: 291 },
  { id: 'B', name: 'Lagerhallen', x: 296, y: 298 },
]

export const NODES: Record<string, MapNode> = Object.fromEntries(list.map((n) => [n.id, n]))

export const EDGES: [string, string][] = [
  ['TS', 'TL'],
  ['TL', 'AL'],
  ['AL', 'A'],
  ['TL', 'LV'],
  ['TS', 'TB'],
  ['TB', 'LA'],
  ['LA', 'LV'],
  ['LV', 'LO'],
  ['LO', 'M'],
  ['LO', 'AG'],
  ['AG', 'AX'],
  ['AX', 'A'],
  ['AX', 'AE'],
  ['AE', 'MT'],
  ['MT', 'MN'],
  ['MN', 'M'],
  ['M', 'MS'],
  ['MS', 'MB'],
  ['TB', 'MB'],
  ['MT', 'TC'],
  ['TC', 'CT'],
  ['CT', 'RC'],
  ['RC', 'RM'],
  ['RM', 'BR'],
  ['BR', 'B'],
  ['MB', 'BE'],
  ['BE', 'BX'],
  ['BX', 'B'],
  ['M', 'HW'],
  ['HW', 'HN'],
  ['HN', 'HE'],
  ['HE', 'RC'],
  ['HW', 'HS'],
  ['HS', 'BN'],
  ['BN', 'BX'],
]

export type Rect = [x: number, y: number, w: number, h: number]

/** Das ganze Hafengelände. Begehbar ist alles darin, was nicht verstellt ist */
export const OUTER: Rect = [28, 38, 302, 282]

export interface Obstacle {
  rect: Rect
  /** Wie es aussieht */
  art: 'container' | 'hallenwand' | 'regal' | 'stapel' | 'kisten' | 'beton' | 'stapler'
  /** Hoch nimmt die Sicht, über niedrig kann man schauen und schießen */
  hoch: boolean
}

const hoch = (art: Obstacle['art'], ...rect: Rect): Obstacle => ({ rect, art, hoch: true })
const niedrig = (art: Obstacle['art'], ...rect: Rect): Obstacle => ({ rect, art, hoch: false })

export const HALLE: Rect = [200, 124, 86, 126]

export const OBSTACLES: Obstacle[] = [
  // Containerblöcke links, dazwischen die beiden Gassen
  hoch('container', 72, 98, 34, 70),
  hoch('container', 130, 82, 22, 86),
  hoch('container', 72, 198, 22, 78),
  hoch('container', 118, 198, 34, 78),
  hoch('container', 200, 82, 86, 42),
  // Lagerhaus: Tore nach Westen (Mitte), Osten (rechter Gang) und Süden (Platz B)
  hoch('hallenwand', 200, 124, 86, 7),
  hoch('hallenwand', 200, 131, 7, 40),
  hoch('hallenwand', 200, 197, 7, 53),
  hoch('hallenwand', 279, 131, 7, 6),
  hoch('hallenwand', 279, 163, 7, 87),
  hoch('hallenwand', 207, 243, 24, 7),
  hoch('hallenwand', 257, 243, 22, 7),
  hoch('regal', 235, 166, 44, 10),
  // Hohe Stapel: nehmen die Sicht
  hoch('stapel', 214, 38, 15, 14),
  hoch('stapel', 84, 38, 15, 12),
  // Niedrige Deckung
  niedrig('beton', 28, 92, 17, 7),
  niedrig('kisten', 82, 72, 15, 12),
  niedrig('beton', 152, 114, 16, 8),
  niedrig('beton', 184, 232, 16, 8),
  niedrig('kisten', 57, 228, 15, 13),
  niedrig('stapler', 260, 207, 15, 20),
  niedrig('beton', 314, 184, 16, 8),
  niedrig('beton', 286, 246, 12, 7),
  niedrig('kisten', 258, 268, 16, 14),
  niedrig('beton', 196, 301, 8, 19),
  niedrig('stapler', 316, 306, 14, 14),
]

const SOLID = OBSTACLES.map((o) => o.rect)
const HIGH = OBSTACLES.filter((o) => o.hoch).map((o) => o.rect)
const LOW = OBSTACLES.filter((o) => !o.hoch).map((o) => o.rect)

/** Kann man hier stehen? margin ist der Mindestabstand zu allem, was im Weg ist */
export function isFloor(x: number, y: number, margin = 0): boolean {
  const [ox, oy, ow, oh] = OUTER
  if (x < ox + margin || x > ox + ow - margin || y < oy + margin || y > oy + oh - margin) return false
  for (const [rx, ry, w, h] of SOLID) if (x > rx - margin && x < rx + w + margin && y > ry - margin && y < ry + h + margin) return false
  return true
}

/** Schneidet die Strecke das Rechteck? */
function hits(x1: number, y1: number, x2: number, y2: number, [rx, ry, w, h]: Rect, pad: number): boolean {
  const dx = x2 - x1
  const dy = y2 - y1
  let lo = 0
  let hi = 1
  for (const [p, d, a, b] of [
    [x1, dx, rx - pad, rx + w + pad],
    [y1, dy, ry - pad, ry + h + pad],
  ]) {
    if (Math.abs(d) < 1e-9) {
      if (p <= a || p >= b) return false
      continue
    }
    const u = (a - p) / d
    const v = (b - p) / d
    lo = Math.max(lo, Math.min(u, v))
    hi = Math.min(hi, Math.max(u, v))
    if (lo >= hi) return false
  }
  return true
}

export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by)

const neighbours: Record<string, string[]> = {}
for (const [a, b] of EDGES) {
  ;(neighbours[a] ??= []).push(b)
  ;(neighbours[b] ??= []).push(a)
}

/** Bereiche auf der Seite der Angreifer: Verteidiger meiden sie beim Rotieren */
export const T_SIDE = new Set(['TS', 'TL', 'TB', 'MB', 'LA', 'LV', 'LO', 'M', 'MS'])

/** Kürzester Weg von Bereich zu Bereich, inklusive Start und Ziel */
export function shortestPath(from: string, to: string, avoid?: Set<string>): string[] {
  if (from === to) return [from]
  const d: Record<string, number> = { [from]: 0 }
  const prev: Record<string, string> = {}
  const open = new Set([from])
  while (open.size) {
    let cur = ''
    for (const n of open) if (!cur || d[n] < d[cur]) cur = n
    open.delete(cur)
    if (cur === to) break
    for (const nb of neighbours[cur]) {
      const nd = d[cur] + dist(NODES[cur].x, NODES[cur].y, NODES[nb].x, NODES[nb].y) * (avoid?.has(nb) ? 3 : 1)
      if (d[nb] === undefined || nd < d[nb]) {
        d[nb] = nd
        prev[nb] = cur
        open.add(nb)
      }
    }
  }
  const path = [to]
  while (path[0] !== from) path.unshift(prev[path[0]])
  return path
}

export function nearestNode(x: number, y: number): string {
  let best = list[0]
  for (const n of list) if (dist(x, y, n.x, n.y) < dist(x, y, best.x, best.y)) best = n
  return best.id
}

/** Kann man geradeaus von hier nach dort laufen? pad hält Abstand zu Ecken */
export function clearLine(x1: number, y1: number, x2: number, y2: number, pad = 0): boolean {
  for (const r of SOLID) if (hits(x1, y1, x2, y2, r, pad)) return false
  return true
}

/** Freie Sicht: Über niedrige Deckung kann man hinwegschauen */
export function seeLine(x1: number, y1: number, x2: number, y2: number): boolean {
  for (const r of HIGH) if (hits(x1, y1, x2, y2, r, 0)) return false
  return true
}

/** So nah muss man an der Deckung stehen, damit sie hilft */
const COVER_REACH = 20
/** Gibt es hier niedrige Deckung in Griffweite? */
export function coverNear(x: number, y: number): boolean {
  return LOW.some(([rx, ry, w, h]) => Math.hypot(Math.max(rx - x, 0, x - rx - w), Math.max(ry - y, 0, y - ry - h)) < 14)
}

/** Steht hier jemand hinter niedriger Deckung, wenn aus dieser Richtung geschossen wird? */
export function inCover(x: number, y: number, fromX: number, fromY: number): boolean {
  const d = dist(x, y, fromX, fromY)
  // Wer direkt davorsteht, schießt über die Deckung hinweg
  if (d < COVER_REACH + 8) return false
  const k = COVER_REACH / d
  return LOW.some((r) => hits(x, y, x + (fromX - x) * k, y + (fromY - y) * k, r, 0))
}

/** Der nächste Bereich, den man ohne Wand dazwischen erreicht */
export function nearestReachableNode(x: number, y: number): string {
  const sorted = [...list].sort((a, b) => dist(x, y, a.x, a.y) - dist(x, y, b.x, b.y))
  return (sorted.find((n) => clearLine(x, y, n.x, n.y)) ?? sorted[0]).id
}

/** Bereichsname für Ereignisse, etwa „Kran“ oder „Mitte“ */
export function zoneName(x: number, y: number): string {
  return NODES[nearestNode(x, y)].name
}

export const SITE_RADIUS = 34

/** Feste Plätze der Verteidiger */
export interface Spot {
  x: number
  y: number
  node: string
  site: Site | 'mid'
}

export const SPOTS: Record<string, Spot> = {
  A1: { x: 37, y: 80, node: 'A', site: 'A' },
  A2: { x: 104, y: 68, node: 'AX', site: 'A' },
  A3: { x: 78, y: 62, node: 'A', site: 'A' },
  B1: { x: 284, y: 279, node: 'B', site: 'B' },
  B2: { x: 312, y: 262, node: 'BR', site: 'B' },
  B3: { x: 304, y: 308, node: 'B', site: 'B' },
  MID: { x: 160, y: 103, node: 'MT', site: 'mid' },
  // Vorgeschobene Plätze bei aggressiver Verteidigung
  A1x: { x: 57, y: 122, node: 'AL', site: 'A' },
  B1x: { x: 240, y: 284, node: 'BX', site: 'B' },
  MIDx: { x: 184, y: 158, node: 'MN', site: 'mid' },
}

/** Sammelpunkte der Verteidiger, bevor sie einen Platz zurückerobern */
export const RETAKE_STAGE: Record<Site, string> = { A: 'MT', B: 'RC' }

/** Wege der Angreifer: über den Haupteingang, durch die Mitte oder durch Gasse und Lagerhaus */
export const ROUTES: Record<string, { path: string[]; stage: string }> = {
  A_unten: { path: ['TS', 'TL', 'AL', 'A'], stage: 'TL' },
  A_gasse: { path: ['TS', 'TL', 'LV', 'LO', 'AG', 'AX', 'A'], stage: 'LO' },
  A_mitte: { path: ['TS', 'TL', 'LV', 'LO', 'M', 'MN', 'MT', 'AE', 'AX', 'A'], stage: 'M' },
  B_unten: { path: ['TS', 'TB', 'MB', 'BE', 'BX', 'B'], stage: 'TB' },
  B_gasse: { path: ['TS', 'TB', 'LA', 'LV', 'LO', 'M', 'HW', 'HS', 'BN', 'BX', 'B'], stage: 'HW' },
  B_mitte: { path: ['TS', 'TB', 'LA', 'LV', 'LO', 'M', 'MS', 'MB', 'BE', 'BX', 'B'], stage: 'M' },
}

/** Wohin eine Granate gehört, wenn im Plan nichts anderes steht */
export const NADE_POINT: Record<Site, { rauch: { x: number; y: number }; blend: { x: number; y: number } }> = {
  A: { rauch: { x: 144, y: 61 }, blend: { x: 66, y: 72 } },
  B: { rauch: { x: 308, y: 240 }, blend: { x: 288, y: 288 } },
}
