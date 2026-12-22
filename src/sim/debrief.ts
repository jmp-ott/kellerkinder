// Debrief: Wo ist das Match gekippt, was lernt ihr daraus, was sagt der Gegner?
// Alles aus Sicht von Team 0. Nur aus den Rundenprotokollen, damit es testbar bleibt.

import { HALF, MAX_ROUNDS, WIN_ROUNDS } from './match'
import type { Attributes, BuyRules, BuyType, RoundLog, Site, TacticId, Team } from './types'

// ---------- Siegchance ----------

/** Stärke einer Ausrüstung für die Siegchance einer Runde */
const BUY_STRENGTH: Record<BuyType, number> = { eco: 0, pistol: 1, force: 1.5, full: 2.5 }

/** Chance von Team 0, die Runde zu gewinnen, nur nach Ausrüstung */
export function roundChance(r: RoundLog): number {
  const d = BUY_STRENGTH[r.buys[0]] - BUY_STRENGTH[r.buys[1]]
  return 1 / (1 + Math.exp(-0.8 * d))
}

const memo = new Map<string, number>()
/** Siegchance von Team 0 bei diesem Spielstand, jede weitere Runde 50:50, Unentschieden zählt halb */
export function matchChance(a: number, b: number): number {
  if (a >= WIN_ROUNDS) return 1
  if (b >= WIN_ROUNDS) return 0
  if (a + b >= MAX_ROUNDS) return a === b ? 0.5 : a > b ? 1 : 0
  const key = `${a}:${b}`
  let v = memo.get(key)
  if (v === undefined) {
    v = 0.5 * matchChance(a + 1, b) + 0.5 * matchChance(a, b + 1)
    memo.set(key, v)
  }
  return v
}

export interface Swing {
  round: RoundLog
  /** Änderung der Siegchance durch diese Runde, −1 bis 1 */
  delta: number
  tag: string
  text: string
  good: boolean
}

/** Wie sehr hat jede Runde die Siegchance verschoben? Erwartete Ausgänge zählen wenig. */
export function swings(rounds: RoundLog[]): number[] {
  return rounds.map((r) => {
    const [a, b] = r.score
    const before = r.winner === 0 ? [a - 1, b] : [a, b - 1]
    const p = roundChance(r)
    const expected = p * matchChance(before[0] + 1, before[1]) + (1 - p) * matchChance(before[0], before[1] + 1)
    return matchChance(a, b) - expected
  })
}

// ---------- Was in einer Runde passiert ist ----------

const nick = (teams: [Team, Team], id: string) => [...teams[0].players, ...teams[1].players].find((p) => p.id === id)?.nick ?? id
const isOwn = (teams: [Team, Team], id: string) => teams[0].players.some((p) => p.id === id)
const list = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}`)
const NUM = ['null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf']
const num = (n: number) => NUM[n] ?? String(n)
const times = (n: number) => (n === 1 ? 'einmal' : `${num(n)}mal`)

/** Stichwort und Satz zu einer Runde */
export function describeRound(r: RoundLog, rounds: RoundLog[], teams: [Team, Team]): { tag: string; text: string } {
  const won = r.winner === 0
  const opp = teams[1].name.split(' ')[0]
  const kills = r.events.filter((e) => e.type === 'kill')
  const alive = [5, 5]
  let best = { own: 5, opp: 5, diff: 0, at: -1 }
  let worst = { own: 5, opp: 5, diff: 0, at: -1 }
  kills.forEach((k, idx) => {
    alive[isOwn(teams, k.victim) ? 0 : 1]--
    const d = alive[0] - alive[1]
    if (alive[0] > 0 && alive[1] > 0) {
      if (d > best.diff) best = { own: alive[0], opp: alive[1], diff: d, at: idx }
      if (d < worst.diff) worst = { own: alive[0], opp: alive[1], diff: d, at: idx }
    }
  })
  const next = rounds.find((x) => x.number === r.number + 1)

  if (!won) {
    if (best.diff >= 2) {
      const fell = kills.slice(best.at + 1).filter((k) => isOwn(teams, k.victim)).map((k) => nick(teams, k.victim))
      return {
        tag: `${best.own} gegen ${best.opp} verloren`,
        text:
          fell.length > 1
            ? `Ihr wart in Überzahl. Danach sind ${list(fell)} nacheinander gefallen.`
            : fell.length
              ? `Ihr wart in Überzahl. Danach ist ${fell[0]} gefallen und es hat nicht mehr gereicht.`
              : r.reason === 'explodiert'
                ? 'Ihr wart in Überzahl, aber zu spät an der Bombe.'
                : r.reason === 'entschaerft'
                  ? 'Ihr wart in Überzahl, aber die Bombe wurde noch entschärft.'
                  : 'Ihr wart in Überzahl, aber die Zeit ist euch davongelaufen.',
      }
    }
    if (r.buys[1] === 'eco' && r.buys[0] !== 'eco')
      return { tag: 'Gegen Eco verloren', text: `${opp} hatte kaum Ausrüstung und hat die Runde trotzdem geholt.` }
    if (r.buys[0] === 'force')
      return {
        tag: 'Force-Buy verloren',
        text: next && next.buys[0] === 'eco' ? `Nach dem Force-Buy war die Kasse leer. Runde ${next.number} musstet ihr sparen.` : 'Das Geld für den Force-Buy war weg, die Runde auch.',
      }
    if (r.reason === 'entschaerft') return { tag: 'Bombe entschärft', text: `Die Bombe lag schon, aber ${opp} hat sie noch entschärft.` }
    if (r.reason === 'explodiert') return { tag: 'Bombe explodiert', text: `${opp} hat die Bombe gelegt und ihr kamt nicht mehr ran.` }
    if (r.number === 1 || r.number === HALF + 1) return { tag: 'Pistolenrunde verloren', text: 'Ohne den Sieg in der Pistolenrunde fehlte das Geld für die nächsten Runden.' }
    if (r.score[1] === WIN_ROUNDS) return { tag: 'Matchball verloren', text: `${opp} hat den letzten Punkt geholt. ${opening(r, teams, false)}` }
    return { tag: 'Runde verloren', text: opening(r, teams, false) }
  }

  if (worst.diff <= -2) {
    const survivors = teams[0].players.filter((p) => !kills.some((k) => k.victim === p.id)).map((p) => p.nick)
    return {
      tag: `${worst.own} gegen ${worst.opp} gewonnen`,
      text:
        survivors.length === 0
          ? 'Alle waren gefallen, aber die gelegte Bombe ist trotzdem explodiert.'
          : survivors.length === 1
            ? `${survivors[0]} hat die Runde in Unterzahl noch gedreht.`
            : `In Unterzahl haben ${list(survivors)} die Runde noch gedreht.`,
    }
  }
  if (r.buys[0] === 'eco' && r.buys[1] !== 'eco') return { tag: 'Eco gewonnen', text: `Mit kaum Ausrüstung habt ihr ${opp} geschlagen. Das kostet sie viel Geld.` }
  if (r.buys[0] === 'force') return { tag: 'Force-Buy gewonnen', text: 'Der Force-Buy hat sich gelohnt. Danach konntet ihr voll kaufen.' }
  if (r.reason === 'entschaerft') return { tag: 'Bombe entschärft', text: 'Die Bombe lag schon, ihr habt sie noch entschärft.' }
  if (r.number === 1 || r.number === HALF + 1) return { tag: 'Pistolenrunde gewonnen', text: 'Der Sieg in der Pistolenrunde brachte das Geld für die nächsten Runden.' }
  if (r.score[0] === WIN_ROUNDS) return { tag: 'Matchball verwandelt', text: `Der letzte Punkt. ${opening(r, teams, true)}` }
  return { tag: 'Runde gewonnen', text: opening(r, teams, true) }
}

/** Wer hat die Runde eröffnet? Der erste Kill entscheidet oft. */
function opening(r: RoundLog, teams: [Team, Team], won: boolean): string {
  const first = r.events.find((e) => e.type === 'kill')
  if (!first || first.type !== 'kill') return won ? 'Ihr habt die Runde sauber geholt.' : 'Die Runde ging glatt an den Gegner.'
  const ownFirst = isOwn(teams, first.killer)
  const lead = `${nick(teams, first.killer)} holte den ersten Kill gegen ${nick(teams, first.victim)} (${first.zone}).`
  if (ownFirst === won) return `${lead} Danach lief die Runde ${won ? 'für euch' : 'für sie'}.`
  return `${lead} Trotzdem ging die Runde ${won ? 'an euch' : 'an sie'}.`
}

/** Die zwei Runden mit dem größten Ausschlag in Richtung Ergebnis, nach Rundennummer sortiert */
export function keyRounds(rounds: RoundLog[], teams: [Team, Team], score: [number, number]): Swing[] {
  const d = swings(rounds)
  const dir = score[0] > score[1] ? 1 : score[0] < score[1] ? -1 : 0
  const ranked = rounds
    .map((r, i) => ({ r, delta: d[i] }))
    .sort((a, b) => (dir === 0 ? Math.abs(b.delta) - Math.abs(a.delta) : dir * (b.delta - a.delta)))
    .slice(0, 2)
    .sort((a, b) => a.r.number - b.r.number)
  return ranked.map(({ r, delta }) => ({ round: r, delta, good: r.winner === 0, ...describeRound(r, rounds, teams) }))
}

// ---------- Was ihr daraus lernt ----------

export type Training =
  | { kind: 'attr'; player: string; attr: keyof Attributes; label: string }
  | { kind: 'tactic'; tactic: TacticId; label: string }
  | { kind: 'rule'; rules: Partial<BuyRules>; label: string }

export interface Finding {
  text: string
  /** Wie auffällig, für die Auswahl der zwei wichtigsten */
  weight: number
  training: Training
}

export const ATTR_NAME: Record<keyof Attributes, string> = {
  aim: 'Aim',
  reaktion: 'Reaktion',
  spielverstaendnis: 'Spielverständnis',
  positionierung: 'Positionierung',
  utility: 'Utility',
  kommunikation: 'Kommunikation',
  nerven: 'Nerven',
  konstanz: 'Konstanz',
  teamplay: 'Teamplay',
  fuehrung: 'Führung',
}

const attrTraining = (team: Team, id: string, attr: keyof Attributes): Training => ({
  kind: 'attr',
  player: id,
  attr,
  label: `${team.players.find((p) => p.id === id)!.nick}: ${ATTR_NAME[attr]}`,
})

export function findings(rounds: RoundLog[], teams: [Team, Team]): Finding[] {
  const out: Finding[] = []
  const own = teams[0]
  const opp = teams[1].name.split(' ')[0]

  // Allein gestorben: als Erster des Teams gefallen und nicht gerächt
  const alone: Record<string, number> = {}
  for (const r of rounds) {
    const kills = r.events.filter((e) => e.type === 'kill')
    const first = kills.find((k) => isOwn(teams, k.victim))
    if (!first) continue
    const avenged = kills.some((k) => k.victim === first.killer && k.t - first.t <= 3)
    if (!avenged) alone[first.victim] = (alone[first.victim] ?? 0) + 1
  }
  const [lonely, n] = Object.entries(alone).sort((a, b) => b[1] - a[1])[0] ?? ['', 0]
  if (n >= 3)
    out.push({
      text: `${nick(teams, lonely)} ist ${times(n)} als Erster allein gefallen.`,
      weight: n / 3,
      training: attrTraining(own, lonely, 'teamplay'),
    })

  // Force-Buys
  const forces = rounds.filter((r) => r.buys[0] === 'force')
  const lostForces = forces.filter((r) => r.winner !== 0).length
  if (forces.length >= 3 && lostForces / forces.length >= 0.6)
    out.push({
      text: `Ihr habt ${num(lostForces)} von ${num(forces.length)} Force-Buys verloren.`,
      weight: lostForces / 2.5,
      training: { kind: 'rule', rules: { sparenUnter2000: true, forceNachPistole: false }, label: 'Kaufregeln: lieber sparen' },
    })

  // Der Gegner stapelt euer Ziel
  const stacked = rounds.filter((r) => r.tIdx === 0 && r.events.some((e) => e.type === 'stack' && e.site === r.tTarget))
  const stackLost = stacked.filter((r) => r.winner !== 0).length
  if (stacked.length >= 4)
    out.push({
      text: `${opp} hat ${times(stacked.length)} auf euer Ziel gestapelt und davon ${num(stackLost)} Runden gewonnen.`,
      weight: stackLost / 2.5,
      training: { kind: 'tactic', tactic: 'fake', label: 'Fake üben' },
    })

  // Pistolenrunden
  const pistols = rounds.filter((r) => r.number === 1 || r.number === HALF + 1)
  if (pistols.length === 2 && pistols.every((r) => r.winner !== 0)) {
    const pk: Record<string, number> = Object.fromEntries(own.players.map((p) => [p.id, 0]))
    for (const r of pistols) for (const e of r.events) if (e.type === 'kill' && e.killer in pk) pk[e.killer]++
    const weakest = Object.entries(pk).sort((a, b) => a[1] - b[1])[0][0]
    out.push({ text: 'Ihr habt beide Pistolenrunden verloren.', weight: 1.3, training: attrTraining(own, weakest, 'aim') })
  }

  // AWP verloren
  const awp = own.players.find((p) => p.role === 'awp')
  if (awp) {
    const lost = rounds.filter((r) => r.equip[awp.id] === 'awp' && r.events.some((e) => e.type === 'kill' && e.victim === awp.id)).length
    if (lost >= 4) out.push({ text: `${awp.nick} hat die AWP ${times(lost)} verloren.`, weight: lost / 4, training: attrTraining(own, awp.id, 'positionierung') })
  }

  // Bombe gelegt und trotzdem verloren (als Verteidiger)
  const planted = rounds.filter((r) => r.tIdx === 1 && r.planted)
  const retakeLost = planted.filter((r) => r.winner !== 0).length
  if (planted.length >= 4 && retakeLost / planted.length >= 0.7) {
    const sup = own.players.find((p) => p.role === 'support') ?? own.players[0]
    out.push({
      text: `Lag die Bombe, habt ihr ${num(retakeLost)} von ${num(planted.length)} Runden verloren.`,
      weight: retakeLost / 4,
      training: attrTraining(own, sup.id, 'utility'),
    })
  }

  // Schwächster Spieler, als Rückfallebene
  const kd = own.players.map((p) => {
    let k = 0
    let d = 0
    for (const r of rounds)
      for (const e of r.events)
        if (e.type === 'kill') {
          if (e.killer === p.id) k++
          if (e.victim === p.id) d++
        }
    return { p, k, d }
  })
  const low = [...kd].sort((a, b) => a.k - a.d - (b.k - b.d))[0]
  out.push({
    text: `${low.p.nick} hatte ${num(low.k)} Kills bei ${num(low.d)} Toden.`,
    weight: Math.max(0.2, (low.d - low.k) / 8),
    training: attrTraining(own, low.p.id, 'aim'),
  })

  // Die zwei auffälligsten, nie zweimal derselbe Spieler
  const picked: Finding[] = []
  for (const f of out.sort((a, b) => b.weight - a.weight)) {
    if (picked.length >= 2) break
    const who = f.training.kind === 'attr' ? f.training.player : null
    if (who && picked.some((g) => g.training.kind === 'attr' && g.training.player === who)) continue
    picked.push(f)
  }
  return picked
}

// ---------- Der gegnerische Coach ----------

/** Ein Satz des gegnerischen Coaches, wenn er sich erkennbar auf euch eingestellt hat */
export function coachQuote(rounds: RoundLog[], teams: [Team, Team]): string | null {
  const own = teams[0].name.split(' ')[0]
  const attacks = rounds.filter((r) => r.tIdx === 0)
  const count: Record<Site, number> = { A: 0, B: 0 }
  for (const r of attacks) count[r.tTarget]++
  const fav: Site = count.A >= count.B ? 'A' : 'B'
  const stacked = attacks.filter((r) => r.events.some((e) => e.type === 'stack' && e.site === fav) && r.tTarget === fav)
  if (stacked.length >= 4 && stacked.filter((r) => r.winner === 1).length / stacked.length >= 0.6)
    return `„${own} spielt immer ${fav}. Diesmal haben wir gewartet.“`
  const to = rounds.find((r) => r.timeouts?.some((t) => t.team === 1))
  if (to) {
    const after = rounds.filter((r) => r.number >= to.number).slice(0, 5)
    if (after.filter((r) => r.winner === 1).length >= 4) return '„Nach unserem Timeout haben wir sie gelesen.“'
  }
  return null
}

/** Bester Spieler des Matches nach Kills */
export function bestPlayer(rounds: RoundLog[], team: Team): { nick: string; kills: number } {
  const k: Record<string, number> = Object.fromEntries(team.players.map((p) => [p.id, 0]))
  for (const r of rounds) for (const e of r.events) if (e.type === 'kill' && e.killer in k) k[e.killer]++
  const [id, kills] = Object.entries(k).sort((a, b) => b[1] - a[1])[0]
  return { nick: team.players.find((p) => p.id === id)!.nick, kills }
}
