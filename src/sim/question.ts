// mrtz fragt: In wenigen entscheidenden Momenten kommt der Ingame-Leader zwischen zwei Runden zum Coach.
// Zwei Antworten, keine kostet ein Timeout. Nur echte Muster lösen eine Frage aus.

import { classify, type AttackSetup } from './setup'
import type { Match } from './match'
import { analyzeTimeout } from './timeout'
import type { TimeoutEffect } from './types'

export interface Answer {
  id: string
  label: string
  /** Wer dafür ist, etwa „mrtz“ oder „Deine Entscheidung“ */
  by: string
  effect: TimeoutEffect
  note: string
}

export interface Question {
  kind: 'stack' | 'sameSite' | 'setup'
  lage: string
  quote: string
  answers: [Answer, Answer]
}

/** Höchstens so viele Fragen pro Match */
export const MAX_QUESTIONS = 4
/** Mindestabstand zwischen zwei Fragen, in Runden */
export const QUESTION_GAP = 3

/** Hat mrtz vor der nächsten Runde eine Frage? `asked` sind die Runden, vor denen schon gefragt wurde. */
export function askCoach(match: Match, i: 0 | 1, picked: AttackSetup[], asked: number[]): Question | null {
  const number = match.nextRound
  if (match.finished || number < 3 || number === 13) return null
  if (asked.length >= MAX_QUESTIONS) return null
  if (asked.some((n) => number - n < QUESTION_GAP)) return null
  const igl = match.cfg.teams[i].players.find((p) => p.role === 'igl')!
  const attacking = match.tIdxFor(number) === i
  const sit = analyzeTimeout(match, i)

  // Der Gegner stapelt euer Ziel
  if (sit.kind === 'stack') {
    const swap = sit.options.find((o) => o.id === 'swap')!
    const stay = sit.options.find((o) => o.id === 'stay')!
    return {
      kind: 'stack',
      lage: sit.lage,
      quote: swap.quote,
      answers: [
        { id: 'swap', label: `Auf ${swap.effect.attack?.sliders.ziel} drehen`, by: igl.nick, effect: swap.effect, note: `mrtz fragt: Ihr dreht den Angriff` },
        {
          id: 'stay',
          label: 'Dranbleiben',
          by: 'Deine Entscheidung',
          effect: { ...stay.effect, attack: match.nextPlan(i) },
          note: 'mrtz fragt: Ihr bleibt dran',
        },
      ],
    }
  }

  // Das aktuelle Setup hat zweimal in Folge verloren
  if (attacking && picked.length >= 2) {
    const mine = match.rounds.filter((r) => r.tIdx === i)
    const [a, b] = mine.slice(-2)
    const cur = b?.plans[i].setup
    if (a && b && cur && a.plans[i].setup?.id === cur.id && a.winner !== i && b.winner !== i) {
      const idx = picked.findIndex((s) => s.id === cur.id)
      const next = picked[(idx + 1) % picked.length]
      const plan = (s: AttackSetup) => ({
        tactic: classify(s),
        sliders: { ...b.plans[i].sliders, ziel: s.ziel ?? 'offen', tempo: s.tempo ?? 1 },
        setup: s,
      })
      return {
        kind: 'setup',
        lage: `„${cur.name}“ hat zweimal in Folge verloren.`,
        quote: `„Sollen wir auf ‚${next.name}‘ wechseln, oder bleiben wir bei ‚${cur.name}‘?“`,
        answers: [
          { id: 'next', label: `Auf „${next.name}“ wechseln`, by: igl.nick, effect: { attack: plan(next) }, note: `mrtz fragt: Ihr wechselt auf ${next.name}` },
          {
            id: 'stay',
            label: `Bei „${cur.name}“ bleiben`,
            by: 'Deine Entscheidung',
            effect: { attack: plan(cur) },
            note: `mrtz fragt: Ihr bleibt bei ${cur.name}`,
          },
        ],
      }
    }
  }

  // Der Gegner kommt immer auf denselben Platz
  if (sit.kind === 'sameSite') {
    const stack = sit.options.find((o) => o.id === 'stack')!
    return {
      kind: 'sameSite',
      lage: sit.lage,
      quote: stack.quote,
      answers: [
        {
          id: 'stack',
          label: `Drei auf ${stack.effect.defense?.sliders.ziel} stellen`,
          by: igl.nick,
          effect: stack.effect,
          note: 'mrtz fragt: Ihr stellt drei auf ihren Platz',
        },
        { id: 'stay', label: 'Beide Plätze halten', by: 'Deine Entscheidung', effect: {}, note: 'mrtz fragt: Ihr haltet beide Plätze' },
      ],
    }
  }
  return null
}
