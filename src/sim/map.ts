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
  { id: 'TL', name: 'Kaimauer', x: 50, y: 195 },
  { id: 'AL', name: 'Kranaufgang', x: 50, y: 128 },
  { id: 'A', name: 'Kran', x: 84, y: 84 },
  { id: 'LV', name: 'Container', x: 115, y: 183 },
  { id: 'M', name: 'Mitte', x: 179, y: 183 },
  { id: 'MT', name: 'Brücke', x: 179, y: 64 },
  { id: 'AE', name: 'Kranbrücke', x: 140, y: 62 },
  { id: 'TC', name: 'Oberer Gang', x: 240, y: 60 },
  { id: 'CT', name: 'CT-Start', x: 308, y: 60 },
  { id: 'RC', name: 'Rechter Gang', x: 308, y: 165 },
  { id: 'BR', name: 'Hallentor', x: 308, y: 235 },
  { id: 'B', name: 'Lagerhallen', x: 272, y: 276 },
  { id: 'BE', name: 'Hallengang', x: 228, y: 298 },
  { id: 'MB', name: 'Unterführung', x: 179, y: 300 },
  { id: 'TB', name: 'Lagerweg', x: 115, y: 300 },
  { id: 'BH', name: 'Halle innen', x: 214, y: 246 },
]

export const NODES: Record<string, MapNode> = Object.fromEntries(list.map((n) => [n.id, n]))

export const EDGES: [string, string][] = [
  ['TS', 'TL'], ['TL', 'AL'], ['AL', 'A'], ['TL', 'LV'], ['LV', 'M'], ['M', 'MT'], ['MT', 'AE'], ['AE', 'A'],
  ['MT', 'TC'], ['TC', 'CT'], ['CT', 'RC'], ['RC', 'BR'], ['BR', 'B'], ['TS', 'TB'], ['TB', 'MB'], ['MB', 'BE'],
  ['BE', 'B'], ['M', 'MB'], ['M', 'BH'], ['BH', 'B'],
]

export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by)

const neighbours: Record<string, string[]> = {}
for (const [a, b] of EDGES) {
  ;(neighbours[a] ??= []).push(b)
  ;(neighbours[b] ??= []).push(a)
}

/** Kürzester Weg von Bereich zu Bereich, inklusive Start und Ziel */
export function shortestPath(from: string, to: string): string[] {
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
      const nd = d[cur] + dist(NODES[cur].x, NODES[cur].y, NODES[nb].x, NODES[nb].y)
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
  A1: { x: 80, y: 92, node: 'A', site: 'A' },
  A2: { x: 126, y: 74, node: 'AE', site: 'A' },
  A3: { x: 100, y: 58, node: 'A', site: 'A' },
  B1: { x: 276, y: 270, node: 'B', site: 'B' },
  B2: { x: 300, y: 246, node: 'BR', site: 'B' },
  B3: { x: 252, y: 258, node: 'B', site: 'B' },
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
  B_mitte: { path: ['TS', 'TL', 'LV', 'M', 'BH', 'B'], stage: 'M' },
}
