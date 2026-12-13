// Entwicklung der eigenen Spieler: Spielpraxis und Training, beides bewusst klein.

import type { Attributes, Role, Team } from './types'

export const GROWTH = {
  /** Pro Match für jeden Spieler auf seine zwei Rollenwerte */
  practice: 0.1,
  /** Ein Training auf einen Wert */
  training: 0.5,
  /** Ein Training auf eine Taktik, in Prozentpunkten einstudiert */
  tactic: 5,
  /** Höchstens so viel über dem Startwert */
  cap: 2,
}

/** Die Werte, die eine Rolle im Match am meisten übt */
export const ROLE_ATTRS: Record<Role, [keyof Attributes, keyof Attributes]> = {
  igl: ['spielverstaendnis', 'fuehrung'],
  awp: ['aim', 'positionierung'],
  entry: ['reaktion', 'aim'],
  support: ['utility', 'teamplay'],
  lurker: ['positionierung', 'nerven'],
}

/** Zuwachs pro Spieler und Wert gegenüber dem Start */
export type Progress = Record<string, Partial<Record<keyof Attributes, number>>>

const round1 = (n: number) => Math.round(n * 100) / 100

function add(p: Progress, id: string, attr: keyof Attributes, n: number): Progress {
  const cur = p[id]?.[attr] ?? 0
  const next = round1(Math.min(GROWTH.cap, cur + n))
  return { ...p, [id]: { ...p[id], [attr]: next } }
}

export function addPractice(p: Progress, team: Team): Progress {
  let out = p
  for (const pl of team.players) for (const a of ROLE_ATTRS[pl.role]) out = add(out, pl.id, a, GROWTH.practice)
  return out
}

export function addTraining(p: Progress, id: string, attr: keyof Attributes): Progress {
  return add(p, id, attr, GROWTH.training)
}

/** Das Team mit allen Zuwächsen; die Werte bleiben höchstens 20 */
export function withProgress(team: Team, p: Progress): Team {
  return {
    ...team,
    players: team.players.map((pl) => {
      const d = p[pl.id]
      if (!d) return pl
      const attrs = { ...pl.attrs }
      for (const [k, v] of Object.entries(d) as [keyof Attributes, number][]) attrs[k] = Math.min(20, attrs[k] + v)
      return { ...pl, attrs }
    }),
  }
}
