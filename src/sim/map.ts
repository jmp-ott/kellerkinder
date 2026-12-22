// Map Hafen als Netz aus Bereichen.
// A oben links (Kran), B unten rechts (Lagerhallen), T-Start unten links, CT-Start oben rechts.
// Eine Figur ist etwa 13 Einheiten hoch, ein Container 17 breit und 38 lang.

import type { Site } from './types'

export const MAP_SIZE = 700

export interface MapNode {
  id: string
  name: string
  x: number
  y: number
}

const list: MapNode[] = [
  // Westen: Kaimauer und Platz A
  { id: 'TS', name: 'T-Start', x: 72, y: 555 },
  { id: 'TL', name: 'Kaimauer', x: 60, y: 430 },
  { id: 'TK', name: 'Kaimauer', x: 60, y: 322 },
  { id: 'AL', name: 'Kranaufgang', x: 62, y: 205 },
  { id: 'A', name: 'Kran', x: 122, y: 112 },
  { id: 'AX', name: 'Kran', x: 187, y: 118 },
  { id: 'AN', name: 'Kran', x: 190, y: 62 },
  { id: 'AW', name: 'Kran', x: 70, y: 80 },
  // Containergasse
  { id: 'GS', name: 'Hinterhof', x: 188, y: 505 },
  { id: 'G1', name: 'Hinterhof', x: 188, y: 457 },
  { id: 'G2', name: 'Containergasse', x: 188, y: 322 },
  { id: 'AG', name: 'Gassenende', x: 188, y: 197 },
  // Querwege zur Mitte
  { id: 'NB', name: 'Querstraße', x: 252, y: 197 },
  { id: 'MW', name: 'Querweg', x: 252, y: 322 },
  { id: 'SW', name: 'Hinterhof', x: 252, y: 457 },
  // Mitte
  { id: 'MT', name: 'Brücke', x: 326, y: 62 },
  { id: 'MN', name: 'Obere Mitte', x: 326, y: 197 },
  { id: 'M', name: 'Mitte', x: 326, y: 322 },
  { id: 'MS', name: 'Untere Mitte', x: 326, y: 457 },
  { id: 'MB', name: 'Unterführung', x: 326, y: 577 },
  // Norden
  { id: 'AE', name: 'Kranbrücke', x: 252, y: 62 },
  { id: 'TC', name: 'Oberer Gang', x: 430, y: 62 },
  { id: 'CT', name: 'CT-Start', x: 610, y: 95 },
  { id: 'NE', name: 'Ladehof', x: 428, y: 194 },
  // Lagerhaus
  { id: 'HN', name: 'Lagerhaus', x: 428, y: 239 },
  { id: 'HO', name: 'Lagerhaus', x: 478, y: 239 },
  { id: 'HW', name: 'Lagerhaus', x: 378, y: 320 },
  { id: 'HM', name: 'Lagerhaus', x: 428, y: 320 },
  { id: 'HE', name: 'Lagerhaus', x: 478, y: 320 },
  { id: 'HI', name: 'Lagerhaus', x: 452, y: 283 },
  { id: 'HS', name: 'Lagerhaus', x: 458, y: 370 },
  // Osten: Gleise mit Güterzug
  { id: 'NR', name: 'Gleise', x: 522, y: 195 },
  { id: 'RI', name: 'Gleise', x: 522, y: 318 },
  { id: 'RS', name: 'Gleise', x: 522, y: 425 },
  { id: 'RG', name: 'Güterzug', x: 560, y: 316 },
  { id: 'RC', name: 'Rechter Gang', x: 618, y: 195 },
  { id: 'RM', name: 'Rechter Gang', x: 618, y: 316 },
  { id: 'BR', name: 'Hallentor', x: 618, y: 405 },
  // Süden und Platz B
  { id: 'TB', name: 'Lagerweg', x: 200, y: 577 },
  { id: 'BE', name: 'Hallengang', x: 400, y: 575 },
  { id: 'BX', name: 'Hallengang', x: 480, y: 572 },
  { id: 'BW', name: 'Hallenrückseite', x: 400, y: 430 },
  { id: 'BN', name: 'Hallenrampe', x: 460, y: 430 },
  { id: 'BO', name: 'Lagerhallen', x: 636, y: 482 },
  { id: 'B', name: 'Lagerhallen', x: 570, y: 525 },
]

export const NODES: Record<string, MapNode> = Object.fromEntries(list.map((n) => [n.id, n]))

export const EDGES: [string, string][] = [
  ['TS', 'TL'],
  ['TL', 'TK'],
  ['TK', 'AL'],
  ['AL', 'A'],
  ['TS', 'GS'],
  ['GS', 'G1'],
  ['G1', 'G2'],
  ['G2', 'AG'],
  ['AG', 'AX'],
  ['AX', 'A'],
  ['TS', 'TB'],
  ['GS', 'TB'],
  ['TK', 'G2'],
  ['G2', 'MW'],
  ['MW', 'M'],
  ['AG', 'NB'],
  ['NB', 'MN'],
  ['G1', 'SW'],
  ['SW', 'MS'],
  ['TB', 'MB'],
  ['MT', 'MN'],
  ['MN', 'M'],
  ['M', 'MS'],
  ['MS', 'MB'],
  ['AX', 'AN'],
  ['AN', 'AE'],
  ['AW', 'A'],
  ['HI', 'HE'],
  ['BO', 'B'],
  ['AE', 'MT'],
  ['MT', 'TC'],
  ['TC', 'CT'],
  ['MN', 'NE'],
  ['NE', 'NR'],
  ['NE', 'HN'],
  ['HN', 'HO'],
  ['HO', 'HE'],
  ['M', 'HW'],
  ['HW', 'HM'],
  ['HM', 'HE'],
  ['HM', 'HS'],
  ['HE', 'HS'],
  ['HE', 'RI'],
  ['HS', 'BN'],
  ['NR', 'CT'],
  ['NR', 'RI'],
  ['RI', 'RS'],
  ['RI', 'RG'],
  ['RG', 'RM'],
  ['CT', 'RC'],
  ['RC', 'NR'],
  ['RC', 'RM'],
  ['RM', 'BR'],
  ['BR', 'B'],
  ['RS', 'B'],
  ['RS', 'BN'],
  ['MS', 'BW'],
  ['BW', 'BN'],
  ['BN', 'B'],
  ['MB', 'BE'],
  ['BE', 'BX'],
  ['BX', 'B'],
]

export type Rect = [x: number, y: number, w: number, h: number]

/** Das ganze Hafengelände. Begehbar ist alles darin, was nicht verstellt ist */
export const OUTER: Rect = [40, 40, 620, 560]

export interface Obstacle {
  rect: Rect
  /** Wie es aussieht */
  art: 'container' | 'hallenwand' | 'regal' | 'stapel' | 'kisten' | 'beton' | 'stapler' | 'waggon' | 'buero'
  /** Hoch nimmt die Sicht, über niedrig kann man schauen und schießen */
  hoch: boolean
}

const hoch = (art: Obstacle['art'], ...rect: Rect): Obstacle => ({ rect, art, hoch: true })
const niedrig = (art: Obstacle['art'], ...rect: Rect): Obstacle => ({ rect, art, hoch: false })

export const HALLE: Rect = [352, 214, 148, 186]

export const OBSTACLES: Obstacle[] = [
  // Containerfelder im Westen, dazwischen Kaimauer, Gasse und Querwege
  hoch('container', 80, 200, 90, 100),
  hoch('container', 80, 345, 90, 92),
  hoch('container', 80, 452, 90, 38),
  hoch('container', 208, 85, 92, 95),
  hoch('container', 208, 214, 92, 86),
  hoch('container', 208, 345, 92, 95),
  hoch('container', 208, 475, 92, 80),
  // Zwischen Mitte und Osten
  hoch('buero', 352, 85, 118, 88),
  hoch('container', 352, 462, 110, 83),
  // Lagerhaus: Tore nach Westen, Norden, Osten und Süden
  hoch('hallenwand', 352, 214, 58, 7),
  hoch('hallenwand', 446, 214, 54, 7),
  hoch('hallenwand', 352, 221, 7, 81),
  hoch('hallenwand', 352, 338, 7, 62),
  hoch('hallenwand', 493, 221, 7, 81),
  hoch('hallenwand', 493, 338, 7, 62),
  hoch('hallenwand', 359, 393, 81, 7),
  hoch('hallenwand', 476, 393, 17, 7),
  hoch('regal', 370, 262, 92, 11),
  hoch('regal', 372, 292, 62, 11),
  hoch('regal', 368, 348, 60, 11),
  // Güterzug auf den Gleisen, dazwischen eine Lücke
  hoch('waggon', 547, 214, 26, 84),
  hoch('waggon', 547, 334, 26, 62),
  // Einzelne Container und hohe Stapel
  hoch('container', 640, 232, 18, 40),
  hoch('container', 480, 135, 38, 17),
  hoch('container', 590, 566, 40, 17),
  hoch('container', 92, 42, 40, 17),
  hoch('stapel', 148, 160, 16, 14),
  hoch('stapel', 505, 498, 16, 14),
  hoch('stapel', 42, 112, 14, 16),
  // Niedrige Deckung: Platz A
  niedrig('beton', 42, 168, 18, 7),
  niedrig('kisten', 150, 78, 16, 13),
  niedrig('kisten', 62, 100, 15, 14),
  niedrig('stapler', 124, 162, 20, 15),
  niedrig('beton', 150, 130, 22, 7),
  // Kaimauer und Gasse
  niedrig('kisten', 40, 262, 12, 14),
  niedrig('beton', 69, 372, 11, 20),
  niedrig('kisten', 170, 262, 9, 15),
  niedrig('beton', 199, 392, 9, 20),
  // Mitte
  niedrig('beton', 300, 142, 17, 8),
  niedrig('beton', 335, 246, 17, 8),
  niedrig('kisten', 300, 372, 15, 14),
  niedrig('beton', 335, 500, 17, 8),
  // Norden und CT-Bereich
  niedrig('kisten', 268, 40, 16, 13),
  niedrig('beton', 396, 73, 20, 7),
  niedrig('stapler', 560, 50, 20, 15),
  // Lagerhaus und Osten
  niedrig('stapler', 366, 370, 20, 15),
  niedrig('kisten', 362, 238, 13, 12),
  niedrig('kisten', 500, 258, 13, 14),
  niedrig('beton', 530, 372, 15, 8),
  niedrig('kisten', 590, 236, 15, 13),
  niedrig('beton', 576, 356, 20, 8),
  // Süden und Platz B
  niedrig('kisten', 118, 580, 16, 13),
  niedrig('beton', 252, 588, 20, 8),
  niedrig('kisten', 424, 545, 16, 13),
  niedrig('kisten', 542, 552, 16, 14),
  niedrig('beton', 628, 452, 22, 7),
  niedrig('kisten', 612, 512, 15, 14),
  niedrig('beton', 470, 474, 20, 7),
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
export const T_SIDE = new Set(['TS', 'TL', 'TK', 'GS', 'G1', 'G2', 'TB', 'MB', 'SW', 'MW', 'M', 'MS'])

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

/** Kommt man von irgendeinem Bereich geradeaus hierher? */
export const reachable = (x: number, y: number) => list.some((n) => dist(x, y, n.x, n.y) < 160 && clearLine(x, y, n.x, n.y))

/** Bereichsname für Ereignisse, etwa „Kran“ oder „Mitte“ */
export function zoneName(x: number, y: number): string {
  return NODES[nearestNode(x, y)].name
}

export const SITE_RADIUS = 42

/** Feste Plätze der Verteidiger */
export interface Spot {
  x: number
  y: number
  node: string
  site: Site | 'mid'
}

export const SPOTS: Record<string, Spot> = {
  A1: { x: 57, y: 152, node: 'A', site: 'A' },
  A2: { x: 158, y: 112, node: 'AX', site: 'A' },
  A3: { x: 104, y: 86, node: 'A', site: 'A' },
  B1: { x: 536, y: 488, node: 'B', site: 'B' },
  B2: { x: 622, y: 482, node: 'BR', site: 'B' },
  B3: { x: 640, y: 556, node: 'B', site: 'B' },
  MID: { x: 312, y: 128, node: 'MT', site: 'mid' },
  // Vorgeschobene Plätze bei aggressiver Verteidigung
  A1x: { x: 60, y: 224, node: 'AL', site: 'A' },
  B1x: { x: 474, y: 566, node: 'BX', site: 'B' },
  MIDx: { x: 338, y: 204, node: 'MN', site: 'mid' },
}

/** Sammelpunkte der Verteidiger, bevor sie einen Platz zurückerobern */
export const RETAKE_STAGE: Record<Site, string> = { A: 'AE', B: 'BR' }

/** Wege der Angreifer: über den Haupteingang, durch die Mitte oder durch Gasse und Lagerhaus */
export const ROUTES: Record<string, { path: string[]; stage: string }> = {
  A_unten: { path: ['TS', 'TL', 'TK', 'AL', 'A'], stage: 'TK' },
  A_gasse: { path: ['TS', 'GS', 'G1', 'G2', 'AG', 'AX', 'A'], stage: 'G2' },
  A_mitte: { path: ['TS', 'GS', 'G1', 'G2', 'MW', 'M', 'MN', 'MT', 'AE', 'AN', 'AX', 'A'], stage: 'M' },
  B_unten: { path: ['TS', 'TB', 'MB', 'BE', 'BX', 'B'], stage: 'MB' },
  B_gasse: { path: ['TS', 'GS', 'G1', 'G2', 'MW', 'M', 'HW', 'HM', 'HS', 'BN', 'B'], stage: 'HW' },
  B_mitte: { path: ['TS', 'GS', 'G1', 'SW', 'MS', 'BW', 'BN', 'B'], stage: 'MS' },
}

/** Wohin eine Granate gehört, wenn im Plan nichts anderes steht */
export const NADE_POINT: Record<Site, { rauch: { x: number; y: number }; blend: { x: number; y: number } }> = {
  A: { rauch: { x: 212, y: 62 }, blend: { x: 122, y: 100 } },
  B: { rauch: { x: 606, y: 440 }, blend: { x: 560, y: 505 } },
}
