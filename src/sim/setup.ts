// Taktikbuch: Ein Angriff besteht aus Weg und Aufgabe für jeden Spieler.
// Die alten vier Taktiken sind fertige Vorlagen darin.

import type { AttackTactic, Level, Player, Role, Site, Target } from './types'

/** Wo der Spieler wartet, bevor es losgeht */
export type Weg = 'A_unten' | 'A_mitte' | 'B_unten' | 'B_mitte'
/** Was er tut, wenn es losgeht */
export type Aufgabe = 'erster' | 'nach' | 'lurk' | 'linie' | 'laerm'

export interface Order {
  weg: Weg
  aufgabe: Aufgabe
}

export interface AttackSetup {
  id: string
  name: string
  /** Ohne Warten sofort auf den Platz (Rush) */
  sofort: boolean
  /** Ziel und Tempo: Im Taktikbuch gehören sie zum Setup */
  ziel?: Target
  tempo?: Level
  /** Befehle nach Spieler-ID; wer fehlt, bekommt den Befehl seiner Rolle aus der Vorlage */
  orders: Record<string, Order>
}

export const WEG_NAME: Record<Weg, string> = {
  A_unten: 'A über Kaimauer',
  A_mitte: 'A über die Brücke',
  B_unten: 'B über Lagerweg',
  B_mitte: 'B über die Mitte',
}

export const AUFGABE_NAME: Record<Aufgabe, string> = {
  erster: 'Als Erster rein',
  nach: 'Nachrücken',
  lurk: 'Lurken',
  linie: 'Linie halten',
  laerm: 'Lärm machen',
}

export const AUFGABE_TEXT: Record<Aufgabe, string> = {
  erster: 'Geht zuerst auf den Platz. Braucht Aim und Reaktion.',
  nach: 'Kommt direkt dahinter und rächt den Ersten. Braucht Teamplay.',
  lurk: 'Kommt spät und allein von der Seite. Braucht Nerven und Stellungsspiel.',
  linie: 'Hält erst eine lange Linie und kommt dann nach. Am besten mit der AWP.',
  laerm: 'Macht vor dem anderen Platz Lärm, um Verteidiger wegzuziehen.',
}

/** Die Aufgabe jeder Rolle in den Vorlagen: Daran wird die Passung gemessen */
export const ROLE_TASK: Record<Role, Aufgabe> = { entry: 'erster', support: 'nach', igl: 'nach', awp: 'nach', lurker: 'lurk' }

const other = (s: Site): Site => (s === 'A' ? 'B' : 'A')
const weg = (s: Site, part: 'unten' | 'mitte') => `${s}_${part}` as Weg

/** Befehle nach Rolle für die vier alten Taktiken */
export function templateOrders(tactic: AttackTactic, target: Site): Record<Role, Order> {
  const o = (w: Weg, a: Aufgabe): Order => ({ weg: w, aufgabe: a })
  const t = target
  switch (tactic) {
    case 'rush':
      return {
        entry: o(weg(t, 'unten'), 'erster'),
        support: o(weg(t, 'unten'), 'nach'),
        igl: o(weg(t, 'unten'), 'nach'),
        awp: o(weg(t, 'unten'), 'nach'),
        lurker: o(weg(t, 'unten'), 'nach'),
      }
    case 'split':
      return {
        entry: o(weg(t, 'unten'), 'erster'),
        support: o(weg(t, 'unten'), 'nach'),
        igl: o(weg(t, 'unten'), 'nach'),
        awp: o(weg(t, 'mitte'), 'nach'),
        lurker: o(weg(t, 'mitte'), 'nach'),
      }
    case 'fake':
      return {
        entry: o(weg(t, 'unten'), 'erster'),
        igl: o(weg(t, 'unten'), 'nach'),
        awp: o(weg(t, 'unten'), 'nach'),
        support: o(weg(other(t), 'unten'), 'laerm'),
        lurker: o(weg(other(t), 'unten'), 'laerm'),
      }
    default:
      return {
        entry: o('B_unten', 'erster'),
        support: o('B_unten', 'nach'),
        igl: o('B_mitte', 'nach'),
        awp: o('B_mitte', 'nach'),
        lurker: o('A_unten', 'lurk'),
      }
  }
}

/** Ein Setup aus einer alten Taktik, für bestimmte Spieler */
export function setupFromTactic(tactic: AttackTactic, target: Site, players: Player[]): AttackSetup {
  const byRole = templateOrders(tactic, target)
  return {
    id: `${tactic}_${target}`,
    name: tactic,
    sofort: tactic === 'rush',
    ziel: tactic === 'default' ? 'offen' : target,
    tempo: tactic === 'rush' ? 2 : 1,
    orders: Object.fromEntries(players.map((p) => [p.id, byRole[p.role]])),
  }
}

/** Welcher alten Taktik ein Setup am nächsten kommt: für Ereignisse, Gegner-Gedächtnis und Timeout-Analyse */
export function classify(s: AttackSetup): AttackTactic {
  const os = Object.values(s.orders)
  if (s.sofort) return 'rush'
  if (os.some((o) => o.aufgabe === 'laerm')) return 'fake'
  const sites = new Set(os.map((o) => o.weg[0]))
  const parts = new Set(os.map((o) => o.weg.slice(2)))
  if (sites.size === 1 && parts.size === 2) return 'split'
  return 'default'
}

/** Der Platz, auf den ein Setup zeigt, wenn das Ziel offen ist: wo die meisten warten */
export function leaning(s: AttackSetup): Site {
  const os = Object.values(s.orders).filter((o) => o.aufgabe !== 'laerm' && o.aufgabe !== 'lurk')
  const a = os.filter((o) => o.weg[0] === 'A').length
  return a * 2 >= os.length ? 'A' : 'B'
}

const TASK_VALUE: Record<Aufgabe, (x: Player['attrs']) => number> = {
  erster: (x) => (x.aim + x.reaktion) / 2,
  nach: (x) => (x.teamplay + x.kommunikation) / 2,
  lurk: (x) => (x.nerven + x.spielverstaendnis) / 2,
  linie: (x) => (x.positionierung + x.konstanz) / 2,
  laerm: (x) => (x.utility + x.kommunikation) / 2,
}

/** Wie gut ein Spieler zu einer Aufgabe passt, gemessen an seinen anderen Aufgaben: etwa −1 bis +1, im Mittel 0 */
export function fit(p: Player, a: Aufgabe): number {
  const all = (Object.keys(TASK_VALUE) as Aufgabe[]).map((k) => TASK_VALUE[k](p.attrs))
  const mean = all.reduce((s, v) => s + v, 0) / all.length
  return Math.max(-1.2, Math.min(1.2, (TASK_VALUE[a](p.attrs) - mean) / 2.5))
}

/** Das Taktikbuch zu Beginn: die alten Taktiken als fertige Einträge */
export function starterBook(players: Player[]): AttackSetup[] {
  const mk = (tactic: AttackTactic, target: Site, id: string, name: string): AttackSetup => ({ ...setupFromTactic(tactic, target, players), id, name })
  return [
    mk('rush', 'B', 'rush-b', 'Rush B'),
    mk('default', 'B', 'default', 'Default'),
    mk('split', 'A', 'split-a', 'Split A'),
    mk('split', 'B', 'split-b', 'Split B'),
    mk('fake', 'A', 'fake-a', 'Lärm B, rein A'),
  ]
}

/** Kurzbeschreibung eines Setups, etwa „Ziel B · schnell · 2 Lurker“ */
export function describe(s: AttackSetup): string {
  const os = Object.values(s.orders)
  const n = (a: Aufgabe) => os.filter((o) => o.aufgabe === a).length
  const parts = [s.ziel && s.ziel !== 'offen' ? `Ziel ${s.ziel}` : 'Ziel offen']
  if (s.sofort) parts.push('sofort rein')
  else parts.push(['langsam', 'normal', 'schnell'][s.tempo ?? 1])
  if (n('lurk')) parts.push(n('lurk') === 1 ? '1 Lurker' : `${n('lurk')} Lurker`)
  if (n('laerm')) parts.push(`${n('laerm')} machen Lärm`)
  if (n('linie')) parts.push(n('linie') === 1 ? '1 hält Linie' : `${n('linie')} halten Linie`)
  return parts.join(' · ')
}
