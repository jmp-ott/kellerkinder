// Timeout: Die Lage in einem Satz und zwei bis drei Vorschläge aus dem Team.
// Der erste Vorschlag ist immer die Antwort, die zur Lage passt. KI-Teams nehmen ihn.

import { ECON } from './economy'
import type { Match } from './match'
import { TACTIC_NAME } from './texts'
import type { Player, Role, SidePlan, Site, Team, TimeoutEffect } from './types'

export type SituationKind = 'stack' | 'sameSite' | 'money' | 'streak' | 'calm'

export interface TimeoutOption {
  id: string
  /** Spieler, der den Vorschlag macht; null bei „Beim Plan bleiben“ */
  player: Player | null
  title: string
  subtitle: string
  quote: string
  pros: string[]
  cons: string[]
  effect: TimeoutEffect
  /** Kurzer Satz für die Ereignisse */
  note: string
}

export interface Situation {
  kind: SituationKind
  lage: string
  options: TimeoutOption[]
}

export const ROLE_NAME: Record<Role, string> = {
  igl: 'Ingame-Leader',
  awp: 'AWP',
  entry: 'Entry',
  support: 'Support',
  lurker: 'Lurker',
}

const COUNT = ['', 'zum ersten', 'zum zweiten', 'zum dritten', 'zum vierten', 'zum fünften', 'zum sechsten']
const other = (s: Site): Site => (s === 'A' ? 'B' : 'A')
const short = (t: Team) => t.name.split(' ')[0]

/** Wie ist die Lage für Team i vor der nächsten Runde, und was schlägt das Team vor? */
export function analyzeTimeout(match: Match, i: 0 | 1): Situation {
  const team = match.cfg.teams[i]
  const opp = match.cfg.teams[1 - i]
  const by = (r: Role) => team.players.find((p) => p.role === r) ?? team.players[0]
  const igl = by('igl')
  const einst = (t: SidePlan['tactic']) => match.cfg.einstudiert[i][t] ?? 50
  const form = (p: Player) => match.form[p.id] ?? 0
  const formPro = (p: Player) => (form(p) > 0.4 ? [`${p.nick} ist in guter Form`] : [])
  const formCon = (p: Player) => (form(p) < -0.4 ? [`${p.nick} ist nicht in Form`] : [])
  const sits = (p: SidePlan) => `${TACTIC_NAME[p.tactic]} sitzt zu ${einst(p.tactic)} %`
  const fresh = (p: SidePlan) => (einst(p.tactic) < 50 ? [`${TACTIC_NAME[p.tactic]} ist erst zu ${einst(p.tactic)} % einstudiert`] : [sits(p)])

  const number = match.nextRound
  const attacking = match.tIdxFor(number) === i
  const plan = match.nextPlan(i)
  const rounds = match.rounds
  const switching = number === 13

  const follow = (p: Player, all: Player[], rest: Partial<TimeoutEffect>): TimeoutEffect => ({
    ...rest,
    follow: p.id,
    snub: all.filter((q) => q !== p).map((q) => q.id),
  })
  const stay = (quote: string, pros: string[], cons: string[], rest: Partial<TimeoutEffect> = {}): TimeoutOption => ({
    id: 'stay',
    player: null,
    title: 'Beim Plan bleiben',
    subtitle: 'Deine Entscheidung',
    quote,
    pros,
    cons,
    effect: rest,
    note: 'Ihr bleibt beim Plan',
  })

  // 1. Der Gegner stapelt das Ziel, auf das ihr angreift
  if (attacking && !switching) {
    const mine = rounds.filter((r) => r.tIdx === i).slice(-4)
    const stacked = mine.filter((r) => r.plans[1 - i].tactic === 'stack' && r.events.some((e) => e.type === 'stack' && e.site === r.tTarget))
    const allStacks = rounds.filter((r) => r.tIdx === i && r.events.some((e) => e.type === 'stack'))
    if (stacked.length >= 2) {
      const site = stacked[stacked.length - 1].tTarget
      const n = allStacks.filter((r) => r.events.some((e) => e.type === 'stack' && e.site === site)).length
      const lurker = by('lurker')
      const fake: SidePlan = { tactic: 'fake', sliders: { ...plan.sliders, ziel: site, tempo: 1 } }
      const swap: SidePlan = { tactic: plan.tactic, sliders: { ...plan.sliders, ziel: other(site) } }
      const both = [igl, lurker]
      const lostThere = stacked.filter((r) => r.winner !== i).length
      return {
        kind: 'stack',
        lage: `${short(opp)} stellt ${COUNT[Math.min(n, 6)]} Mal drei Spieler auf ${site}. ${
          lostThere >= 2 ? `Ihr habt dort ${lostThere} von ${stacked.length} Runden verloren.` : 'Euer Angriff läuft direkt hinein.'
        }`,
        options: [
          {
            id: 'swap',
            player: igl,
            title: igl.nick,
            subtitle: ROLE_NAME[igl.role],
            quote: `„Wir drehen auf ${other(site)}. Da stehen höchstens zwei.“`,
            pros: [`Trifft ${other(site)}, solange es schwach besetzt ist`, sits(swap), `${igl.nick} fühlt sich bestätigt`],
            cons: [`Merken sie es, stapeln sie bald ${other(site)}`, `${lurker.nick} fühlt sich übergangen`],
            effect: follow(igl, both, { attack: swap }),
            note: `Timeout: Ihr folgt ${igl.nick} und dreht auf ${other(site)}`,
          },
          {
            id: 'fake',
            player: lurker,
            title: lurker.nick,
            subtitle: ROLE_NAME[lurker.role],
            quote: `„Ich mache Lärm auf ${other(site)}. Wenn sie rotieren, nehmt ihr ${site}.“`,
            pros: ['Lockt Verteidiger von ' + site + ' weg', ...formPro(lurker)],
            cons: [...(einst('fake') < 60 ? [`Fake ist erst zu ${einst('fake')} % einstudiert`] : []), `${igl.nick} fühlt sich übergangen`, ...formCon(lurker)],
            effect: follow(lurker, both, { attack: fake }),
            note: `Timeout: Ihr folgt ${lurker.nick} und täuscht ${other(site)} an`,
          },
          stay(
            `Weiter ${TACTIC_NAME[plan.tactic]} auf ${site}. Noch ein Mal rechnen sie vielleicht nicht damit.`,
            [sits(plan)],
            ['Ihr werdet noch leichter auszurechnen'],
          ),
        ],
      }
    }
  }

  // 2. Der Gegner greift immer denselben Platz an
  if (!attacking && !switching) {
    // Ein echtes Muster: dreimal hintereinander derselbe Platz mit derselben Taktik
    const theirs = rounds.filter((r) => r.tIdx !== i && (r.number <= 12) === (number <= 12)).slice(-3)
    const seen = (r: (typeof rounds)[number]) => {
      const e = r.events.find((x) => x.type === 'execute')
      return e && e.type === 'execute' ? e.tactic : null
    }
    const site: Site = theirs[theirs.length - 1]?.tTarget ?? 'A'
    const shown = theirs.length ? seen(theirs[0]) : null
    const same = theirs.length === 3 && shown !== null && theirs.every((r) => r.tTarget === site && seen(r) === shown)
    if (same) {
      const entry = by('entry')
      const stack: SidePlan = { tactic: 'stack', sliders: { ...plan.sliders, ziel: site } }
      const push: SidePlan = { tactic: 'standard', sliders: { ...plan.sliders, ziel: 'offen', aggressivitaet: 2 } }
      const both = [igl, entry]
      return {
        kind: 'sameSite',
        lage: `${short(opp)} kam dreimal hintereinander mit ${TACTIC_NAME[shown!]} auf ${site}.`,
        options: [
          {
            id: 'stack',
            player: igl,
            title: igl.nick,
            subtitle: ROLE_NAME[igl.role],
            quote: `„Wir stellen drei auf ${site} und warten dort auf sie.“`,
            pros: ['Fängt ihren Lieblingsangriff ab', `${igl.nick} fühlt sich bestätigt`],
            cons: [`${other(site)} ist dann fast leer`, ...(einst('stack') < 50 ? [`Stack ist erst zu ${einst('stack')} % einstudiert`] : [])],
            effect: follow(igl, both, { defense: stack }),
            note: `Timeout: Ihr folgt ${igl.nick} und stellt drei auf ${site}`,
          },
          {
            id: 'push',
            player: entry,
            title: entry.nick,
            subtitle: ROLE_NAME[entry.role],
            quote: '„Wir gehen ihnen entgegen und nehmen die Duelle früh.“',
            pros: ['Bringt sie aus dem Rhythmus', ...formPro(entry)],
            cons: ['Wer früh fällt, fehlt beim Halten', `${igl.nick} fühlt sich übergangen`],
            effect: follow(entry, both, { defense: push }),
            note: `Timeout: Ihr folgt ${entry.nick} und spielt aggressiv`,
          },
          stay(`Weiter ${TACTIC_NAME[plan.tactic]}. Beide Plätze bleiben besetzt.`, [sits(plan)], [`${short(opp)} kommt weiter auf ${site}`]),
        ],
      }
    }
  }

  // 3. Das Geld ist knapp
  const money = team.players.reduce((s, p) => s + match.money[p.id], 0)
  const roundInHalf = number > 12 ? number - 12 : number
  if (!switching && roundInHalf > 1 && money < 5 * (ECON.full - 1000)) {
    const sup = by('support')
    const entry = by('entry')
    const both = [sup, entry]
    const next = money + 5 * 1900
    return {
      kind: 'money',
      lage: `Ihr habt zusammen nur ${money.toLocaleString('de-DE')} $. Für volle Ausrüstung bräuchtet ihr über 20.000 $.`,
      options: [
        {
          id: 'eco',
          player: sup,
          title: sup.nick,
          subtitle: ROLE_NAME[sup.role],
          quote: '„Diese Runde sparen wir alle. Danach kaufen wir voll.“',
          pros: [next >= 20000 ? 'Nächste Runde volle Ausrüstung' : 'Nächste Runde deutlich mehr Geld', `${sup.nick} fühlt sich bestätigt`],
          cons: ['Diese Runde ist kaum zu gewinnen', `${entry.nick} fühlt sich übergangen`],
          effect: follow(sup, both, { buy: 'eco' }),
          note: `Timeout: Ihr folgt ${sup.nick} und spart`,
        },
        {
          id: 'force',
          player: entry,
          title: entry.nick,
          subtitle: ROLE_NAME[entry.role],
          quote: '„Wir kaufen jetzt, was geht. Damit rechnen sie nicht.“',
          pros: ['Überrascht einen Gegner, der mit Sparen rechnet', ...formPro(entry)],
          cons: ['Danach ist das Geld weg', `${sup.nick} fühlt sich übergangen`],
          effect: follow(entry, both, { buy: 'force' }),
          note: `Timeout: Ihr folgt ${entry.nick} und kauft alles`,
        },
        stay('Die Kaufregeln entscheiden wie gehabt.', ['Kein Hin und Her'], ['Ihr bleibt vielleicht länger knapp']),
      ],
    }
  }

  // 4. Mehrere Runden in Folge verloren, oder ein ruhiger Moment
  const lost = match.streak(i)
  const lurker = by('lurker')
  const both = [igl, lurker]
  const lage =
    lost >= 3
      ? `${lost} Runden in Folge verloren. ${short(opp)} hat gerade den Lauf.`
      : `Stand ${match.score[i]}:${match.score[1 - i]}. Kein klares Muster beim Gegner.`
  const calm: SidePlan = attacking
    ? { tactic: 'default', sliders: { ...plan.sliders, tempo: 0, ziel: 'offen' } }
    : { tactic: 'standard', sliders: { ...plan.sliders, aggressivitaet: 0 } }
  const lurk: SidePlan = attacking
    ? { tactic: 'split', sliders: { ...plan.sliders, ziel: plan.sliders.ziel } }
    : { tactic: 'standard', sliders: { ...plan.sliders, aggressivitaet: 2 } }
  const side = attacking ? 'attack' : 'defense'
  return {
    kind: lost >= 3 ? 'streak' : 'calm',
    lage,
    options: [
      {
        id: 'calm',
        player: igl,
        title: igl.nick,
        subtitle: ROLE_NAME[igl.role],
        quote: attacking ? '„Ruhig bleiben. Langsam spielen, Infos sammeln, dann entscheiden.“' : '„Zurückhalten. Wir verschenken keine Duelle mehr.“',
        pros: [`${igl.nick} fühlt sich bestätigt`, ...fresh(calm).filter((t) => !t.includes('erst'))],
        cons: [...fresh(calm).filter((t) => t.includes('erst')), `${lurker.nick} fühlt sich übergangen`],
        effect: follow(igl, both, { [side]: calm }),
        note: `Timeout: Ihr folgt ${igl.nick} und spielt ruhiger`,
      },
      {
        id: 'lurk',
        player: lurker,
        title: lurker.nick,
        subtitle: ROLE_NAME[lurker.role],
        quote: attacking ? '„Ich gehe allein hinten rum und falle ihnen in den Rücken.“' : '„Ich gehe allein vor und hole uns Infos.“',
        pros: [attacking ? 'Greift von zwei Seiten an' : 'Ihr wisst früher, wohin sie gehen', ...formPro(lurker)],
        cons: [...fresh(lurk).filter((t) => t.includes('erst')), `${igl.nick} fühlt sich übergangen`, ...formCon(lurker)],
        effect: follow(lurker, both, { [side]: lurk }),
        note: `Timeout: Ihr folgt ${lurker.nick}`,
      },
      stay(`Weiter ${TACTIC_NAME[plan.tactic]}. Ein Lauf hält nicht ewig.`, [sits(plan)], lost >= 3 ? ['Der Gegner bleibt im Rhythmus'] : ['Keine neue Idee']),
    ],
  }
}
