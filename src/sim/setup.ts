// Taktikbuch: Ein Angriff besteht aus Weg und Aufgabe für jeden Spieler.
// Die alten vier Taktiken sind fertige Vorlagen darin.

import type { AttackTactic, Level, Player, Role, RoundLog, Site, Target } from './types'

/** Wo der Spieler wartet, bevor es losgeht */
export type Weg = 'A_unten' | 'A_gasse' | 'A_mitte' | 'B_unten' | 'B_gasse' | 'B_mitte'
/** Was er tut, wenn es losgeht */
export type Aufgabe = 'erster' | 'nach' | 'lurk' | 'linie' | 'laerm'

export interface Order {
  weg: Weg
  aufgabe: Aufgabe
}

export interface Spot {
  x: number
  y: number
}

export interface AttackSetup {
  id: string
  name: string
  /** Ohne Warten sofort auf den Platz (Rush) */
  sofort: boolean
  /** Ziel und Tempo: Im Taktikbuch gehören sie zum Setup */
  ziel?: Target
  tempo?: Level
  /** Wohin Rauch und Blend fliegen, wenn du die Runde führst. Ohne Angabe die üblichen Stellen */
  rauch?: Spot
  blend?: Spot
  /** Wie gut das Team das Setup kann, 0 bis 100 */
  einst?: number
  /** Befehle nach Spieler-ID; wer fehlt, bekommt den Befehl seiner Rolle aus der Vorlage */
  orders: Record<string, Order>
}

export const WEG_NAME: Record<Weg, string> = {
  A_unten: 'A über Kaimauer',
  A_gasse: 'A durch die Gasse',
  A_mitte: 'A über die Brücke',
  B_unten: 'B über Lagerweg',
  B_gasse: 'B durchs Lagerhaus',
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
  if (sites.size === 1 && parts.size >= 2) return 'split'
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
export function starterBook(players: Player[], einst: Record<AttackTactic, number> = { rush: 90, default: 75, split: 40, fake: 20 }): AttackSetup[] {
  const mk = (tactic: AttackTactic, target: Site, id: string, name: string): AttackSetup => ({
    ...setupFromTactic(tactic, target, players),
    id,
    name,
    einst: einst[tactic],
  })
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

/** So gut sitzt ein ganz neues Setup */
export const NEW_EINST = 30

/** Einstudiert nach einer Änderung: Pro Spieler mit neuem Befehl 10 Punkte weniger, ein neuer Ablauf kostet 20 */
export function einstAfterEdit(before: AttackSetup, after: AttackSetup): number {
  const old = before.einst ?? NEW_EINST
  let loss = 0
  for (const [id, o] of Object.entries(after.orders)) {
    const p = before.orders[id]
    if (!p || p.weg !== o.weg || p.aufgabe !== o.aufgabe) loss += 10
  }
  if (before.sofort !== after.sofort) loss += 20
  return Math.max(Math.min(old, NEW_EINST), old - loss)
}

/** Wie das Team mit dem Taktikbuch angreift: Hauptplan zuerst, nach zwei verlorenen Runden in Folge das nächste Setup */
export function bookIndex(results: boolean[], count: number): number {
  let idx = 0
  let lost = 0
  for (const won of results) {
    if (won) lost = 0
    else if (++lost >= 2) {
      idx = (idx + 1) % count
      lost = 0
    }
  }
  return idx
}

export interface SetupStat {
  id: string
  name: string
  played: number
  won: number
  /** Eröffnungsduelle in diesen Runden gewonnen */
  openings: number
  /** Wer in diesen Runden am meisten getroffen hat */
  best?: { nick: string; kills: number; aufgabe: Aufgabe }
}

/** Was jedes Setup im Match gebracht hat */
export function setupStats(rounds: RoundLog[], team: 0 | 1, players: Player[]): SetupStat[] {
  const out = new Map<string, SetupStat & { kills: Record<string, number> }>()
  const mine = new Set(players.map((p) => p.id))
  for (const r of rounds) {
    const s = r.tIdx === team ? r.plans[team].setup : undefined
    if (!s) continue
    const st = out.get(s.id) ?? { id: s.id, name: s.name, played: 0, won: 0, openings: 0, kills: {} }
    st.played++
    if (r.winner === team) st.won++
    const kills = r.events.filter((e) => e.type === 'kill')
    const first = kills[0]
    if (first && first.type === 'kill' && mine.has(first.killer)) st.openings++
    for (const k of kills) if (k.type === 'kill' && mine.has(k.killer)) st.kills[k.killer] = (st.kills[k.killer] ?? 0) + 1
    out.set(s.id, st)
    const top = Object.entries(st.kills).sort((a, b) => b[1] - a[1])[0]
    if (top) {
      const p = players.find((x) => x.id === top[0])!
      st.best = { nick: p.nick, kills: top[1], aufgabe: s.orders[p.id]?.aufgabe ?? ROLE_TASK[p.role] }
    }
  }
  return [...out.values()].map(({ kills: _k, ...rest }) => rest).sort((a, b) => b.played - a.played)
}
