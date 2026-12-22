// Trockenübung: derselbe Ablauf wie im Match, nur ohne Gegner. Grundlage für die Taktikvorschau.

import { SLIDERS_DEFAULT } from './ai'
import { NODES, SPOTS, nearestNode } from './map'
import { createRng } from './rng'
import { defenseSpots, openRound } from './round'
import { classify, leaning, type AttackSetup } from './setup'
import { KRAKEN } from './teams'
import type { Site, Team } from './types'

export interface DryFrame {
  t: number
  /** x, y, Blickrichtung je Spieler */
  p: [number, number, number][]
}

export interface DryNade {
  kind: 'rauch' | 'blend'
  x: number
  y: number
  from: { x: number; y: number }
  start: number
  land: number
}

export interface DryRun {
  target: Site
  frames: DryFrame[]
  nades: DryNade[]
  /** Wann es losgeht und wann die Bombe liegt */
  go: number
  plant: number
}

export function rehearse(setup: AttackSetup, team: Team): DryRun {
  const target = setup.ziel && setup.ziel !== 'offen' ? setup.ziel : leaning(setup)
  const equip = Object.fromEntries([...team.players, ...KRAKEN.players].map((p) => [p.id, 'full' as const]))
  const plan = { tactic: classify(setup), sliders: { ...SLIDERS_DEFAULT, ziel: target, tempo: setup.tempo ?? 1 }, setup }
  const live = openRound({
    rng: createRng(7),
    tIdx: 0,
    dry: true,
    teams: [
      { team, plan, equip, form: {}, einstudiert: setup.einst ?? 50 },
      { team: KRAKEN, plan: { tactic: 'standard', sliders: SLIDERS_DEFAULT }, equip, form: {}, einstudiert: 50 },
    ],
  })
  const c = live.takeOver(0)
  const frames: DryFrame[] = []
  const nades: DryNade[] = []
  const seen = new Set<object>()
  const shot = () => frames.push({ t: live.t, p: c.own.map((a) => [a.x, a.y, c.facing.get(a.p.id) ?? 0]) })
  shot()
  while (!live.done) {
    live.step()
    for (const g of c.throws)
      if (!seen.has(g)) {
        seen.add(g)
        nades.push({ kind: g.kind, x: g.to.x, y: g.to.y, from: { x: g.from.x, y: g.from.y }, start: g.start, land: g.land })
      }
    shot()
  }
  const go = live.events.find((e) => e.type === 'execute')?.t ?? 0
  return { target, frames, nades, go, plant: live.planted ? live.plantedAt : live.t }
}

/** Wo deine Leute in der Verteidigung stehen und wohin sie schauen */
export function defenseLayout(stack: Site | null, aggressivitaet: number, team: Team): { nick: string; x: number; y: number; face: number }[] {
  const spots = defenseSpots(stack, aggressivitaet)
  // Dort kommen die Angreifer her
  const from: Record<string, string> = { A1: 'AL', A2: 'AG', A3: 'AL', B1: 'BE', B2: 'BN', B3: 'BX', MID: 'M', A1x: 'TL', B1x: 'MB', MIDx: 'MS' }
  return team.players.map((p) => {
    const key = spots[p.role] ?? 'MID'
    const s = SPOTS[key]
    const n = NODES[from[key] ?? nearestNode(s.x, s.y)]
    return { nick: p.nick, x: s.x, y: s.y, face: Math.atan2(n.y - s.y, n.x - s.x) }
  })
}
