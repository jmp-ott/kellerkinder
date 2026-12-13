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
  { id: 'TS', name: 'T-Start', x: 50, y: 300 },
  { id: 'TL', name: 'Kaimauer', x: 50, y: 183 },
  { id: 'AL', name: 'Kranaufgang', x: 50, y: 128 },
  { id: 'A', name: 'Kran', x: 58, y: 62 },
  { id: 'LV', name: 'Container', x: 115, y: 183 },
  { id: 'M', name: 'Mitte', x: 179, y: 183 },
  { id: 'MT', name: 'Brücke', x: 179, y: 64 },
  { id: 'AE', name: 'Kranbrücke', x: 140, y: 62 },
  { id: 'TC', name: 'Oberer Gang', x: 240, y: 60 },
  { id: 'CT', name: 'CT-Start', x: 308, y: 60 },
  { id: 'RC', name: 'Rechter Gang', x: 308, y: 165 },
  { id: 'BR', name: 'Hallentor', x: 308, y: 235 },
  { id: 'B', name: 'Lagerhallen', x: 296, y: 298 },
  { id: 'BE', name: 'Hallengang', x: 228, y: 298 },
  { id: 'MB', name: 'Unterführung', x: 179, y: 300 },
  { id: 'TB', name: 'Lagerweg', x: 115, y: 300 },
]

export const NODES: Record<string, MapNode> = Object.fromEntries(list.map((n) => [n.id, n]))

export const EDGES: [string, string][] = [
  ['TS', 'TL'], ['TL', 'AL'], ['AL', 'A'], ['TL', 'LV'], ['LV', 'M'], ['M', 'MT'], ['MT', 'AE'], ['AE', 'A'],
  ['MT', 'TC'], ['TC', 'CT'], ['CT', 'RC'], ['RC', 'BR'], ['BR', 'B'], ['TS', 'TB'], ['TB', 'MB'], ['MB', 'BE'],
  ['BE', 'B'], ['M', 'MB'],
]

/** Begehbare Gänge wie im Entwurf 4-Match: [x, y, Breite, Höhe]. Alles andere ist Wand. */
export const FLOORS: [number, number, number, number][] = [
  [28, 38, 302, 44],
  [28, 276, 302, 44],
  [28, 38, 44, 282],
  [286, 38, 44, 282],
  [158, 38, 42, 282],
  [72, 168, 86, 30],
]

/** Liegt der Punkt im Gang? Mit Abstand: auch alles im Umkreis von margin ist Gang. */
export function isFloor(x: number, y: number, margin = 0): boolean {
  const inside = (px: number, py: number) => FLOORS.some(([fx, fy, w, h]) => px >= fx && px <= fx + w && py >= fy && py <= fy + h)
  if (margin <= 0) return inside(x, y)
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]])
    if (!inside(x + dx * margin, y + dy * margin)) return false
  return true
}

export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by)

const neighbours: Record<string, string[]> = {}
for (const [a, b] of EDGES) {
  ;(neighbours[a] ??= []).push(b)
  ;(neighbours[b] ??= []).push(a)
}

/** Kürzester Weg von Bereich zu Bereich, inklusive Start und Ziel */
/** Bereiche auf der Seite der Angreifer: Verteidiger meiden sie beim Rotieren */
export const T_SIDE = new Set(['TS', 'TL', 'TB', 'MB', 'LV', 'M'])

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

/** Freie Sicht zwischen zwei Punkten, also keine Wand dazwischen */
export function clearLine(x1: number, y1: number, x2: number, y2: number): boolean {
  const steps = Math.ceil(dist(x1, y1, x2, y2) / 3)
  for (let k = 1; k < steps; k++) if (!isFloor(x1 + ((x2 - x1) * k) / steps, y1 + ((y2 - y1) * k) / steps)) return false
  return true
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
  A1: { x: 50, y: 74, node: 'A', site: 'A' },
  A2: { x: 126, y: 64, node: 'AE', site: 'A' },
  A3: { x: 90, y: 54, node: 'A', site: 'A' },
  B1: { x: 300, y: 296, node: 'B', site: 'B' },
  B2: { x: 308, y: 250, node: 'BR', site: 'B' },
  B3: { x: 256, y: 302, node: 'B', site: 'B' },
  MID: { x: 179, y: 104, node: 'MT', site: 'mid' },
  // Vorgeschobene Plätze bei aggressiver Verteidigung
  A1x: { x: 58, y: 118, node: 'AL', site: 'A' },
  B1x: { x: 238, y: 290, node: 'BE', site: 'B' },
  MIDx: { x: 179, y: 160, node: 'M', site: 'mid' },
}

/** Wege der Angreifer: über unten (Haupteingang) oder durch die Mitte */
/** Sammelpunkte der Verteidiger, bevor sie einen Platz zurückerobern */
export const RETAKE_STAGE: Record<Site, string> = { A: 'MT', B: 'RC' }

export const ROUTES: Record<string, { path: string[]; stage: string }> = {
  A_unten: { path: ['TS', 'TL', 'AL', 'A'], stage: 'TL' },
  A_mitte: { path: ['TS', 'TL', 'LV', 'M', 'MT', 'AE', 'A'], stage: 'MT' },
  B_unten: { path: ['TS', 'TB', 'MB', 'BE', 'B'], stage: 'TB' },
  B_mitte: { path: ['TS', 'TL', 'LV', 'M', 'MB', 'BE', 'B'], stage: 'M' },
}
