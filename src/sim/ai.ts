// Planer: Wer spielt in einer Runde welche Taktik?

import type { Planner } from './match'
import type { AiStyle, AttackTactic, Level, SidePlan, Site, Sliders, TacticId } from './types'

export const SLIDERS_DEFAULT: Sliders = { tempo: 1, ziel: 'offen', aggressivitaet: 1, granaten: 1 }

/** Fester Plan, wie ihn der Spieler vor dem Match wählt */
export function fixedPlanner(attack: SidePlan, defense: SidePlan): Planner {
  return (ctx) => (ctx.side === 'T' ? attack : defense)
}

export const simplePlanner = fixedPlanner(
  { tactic: 'default', sliders: SLIDERS_DEFAULT },
  { tactic: 'standard', sliders: SLIDERS_DEFAULT },
)

interface StyleDef {
  attack: Record<AttackTactic, number>
  tempo: Level
  aggr: Level
  gran: Level
  /** Wie oft sie stapeln, wenn sie nichts über den Gegner wissen */
  stackBase: number
  /** Wie stark sie sich auf den Gegner einstellen, 0 bis 1 */
  adapt: number
  defAggr: Level
  /** Lieblingsplatz im Angriff und wie oft sie ihn wählen */
  attackPref: { site: Site; p: number }
  /** Wo sie stapeln, solange sie nichts über den Gegner wissen */
  stackPref: Site
  /** Wie treu sie ihrer Aufstellung bleiben, solange sie nicht zweimal in Folge verlieren */
  stick: number
}

export const STYLES: Record<AiStyle, StyleDef> = {
  rotfuchs: { attack: { rush: 0.55, split: 0.25, default: 0.1, fake: 0.1 }, tempo: 2, aggr: 2, gran: 1, stackBase: 0.15, adapt: 0.3, defAggr: 2, attackPref: { site: 'B', p: 0.6 }, stackPref: 'B', stick: 0.6 },
  ostwall: { attack: { rush: 0.05, split: 0.2, default: 0.6, fake: 0.15 }, tempo: 0, aggr: 0, gran: 2, stackBase: 0.12, adapt: 0.45, defAggr: 0, attackPref: { site: 'A', p: 0.5 }, stackPref: 'A', stick: 0.85 },
  kraken: { attack: { rush: 0.15, split: 0.3, default: 0.35, fake: 0.2 }, tempo: 1, aggr: 1, gran: 1, stackBase: 0.45, adapt: 0.9, defAggr: 1, attackPref: { site: 'A', p: 0.2 }, stackPref: 'A', stick: 0.7 },
}

/** Wie gut die KI-Teams ihre Taktiken einstudiert haben */
export function aiEinstudiert(style: AiStyle): Partial<Record<TacticId, number>> {
  const s = STYLES[style]
  const out: Partial<Record<TacticId, number>> = { standard: 75, stack: style === 'kraken' ? 85 : 60 }
  for (const [t, w] of Object.entries(s.attack)) out[t as TacticId] = Math.round(45 + w * 80)
  return out
}

/** Was die KI über die Angriffe des Gegners weiß (aus früheren Matches) */
export interface OpponentMemory {
  A: number
  B: number
  /** Wie viele dieser Angriffe ein Rush waren */
  rush?: number
}

export function aiPlanner(style: AiStyle, memory?: OpponentMemory): Planner {
  const s = STYLES[style]
  return (ctx) => {
    const { rng } = ctx
    // Wie echte Teams: bei einer Aufstellung bleiben, bis sie zweimal hintereinander damit verlieren
    const mine = ctx.history.filter((h) => (ctx.side === 'T' ? h.tIdx === ctx.self : h.tIdx !== ctx.self))
    const last = mine[mine.length - 1]
    const prev = mine[mine.length - 2]
    const sameHalf = last && (last.number <= 12) === (ctx.round <= 12)
    const lostTwice = !!prev && last.winner !== ctx.self && prev.winner !== ctx.self
    const keep = sameHalf && !lostTwice && rng.chance(s.stick)
    if (ctx.side === 'T') {
      if (keep) {
        const plan = last.plans[ctx.self]
        // Nur wenn der Gegner genau dort zweimal gestapelt hat, weichen sie trotzdem aus
        const seen = mine.slice(-3).flatMap((h) => h.events.filter((e) => e.type === 'stack')).map((e) => (e.type === 'stack' ? e.site : 'A'))
        const blocked = (['A', 'B'] as Site[]).find((x) => seen.filter((y) => y === x).length >= 2 && last.tTarget === x)
        if (!blocked || !rng.chance(s.adapt)) return { ...plan, sliders: { ...plan.sliders, ziel: plan.sliders.ziel === 'offen' ? last.tTarget : plan.sliders.ziel } }
      }
      let r = rng.next()
      let tactic: AttackTactic = 'default'
      for (const [t, w] of Object.entries(s.attack) as [AttackTactic, number][]) {
        if (r < w) {
          tactic = t
          break
        }
        r -= w
      }
      // Gewohnheit: der Lieblingsplatz
      let ziel: Sliders['ziel'] = rng.chance(s.attackPref.p) ? s.attackPref.site : 'offen'
      // Erst wenn der Gegner zweimal am selben Platz gestapelt hat, weichen sie aus
      const seen = ctx.history
        .filter((h) => h.tIdx === ctx.self)
        .slice(-3)
        .flatMap((h) => h.events.filter((e) => e.type === 'stack'))
        .map((e) => (e.type === 'stack' ? e.site : 'A'))
      for (const site of ['A', 'B'] as Site[])
        if (seen.filter((x) => x === site).length >= 2 && rng.chance(s.adapt)) ziel = site === 'A' ? 'B' : 'A'
      return { tactic, sliders: { tempo: s.tempo, ziel, aggressivitaet: s.aggr, granaten: s.gran } }
    }

    if (keep) return last.plans[ctx.self]

    // Verteidigung: Wohin greift der Gegner meistens an?
    const count: Record<Site, number> = { A: memory?.A ?? 0, B: memory?.B ?? 0 }
    for (const h of ctx.history) if (h.tIdx !== ctx.self) count[h.tTarget] += 1
    const total = count.A + count.B
    const lean = total ? Math.abs(count.A - count.B) / total : 0
    const favourite: Site = count.A >= count.B ? 'A' : 'B'
    const stackChance = Math.min(0.85, s.stackBase + lean * s.adapt * Math.min(1, total / 4))
    // Rusht der Gegner oft, gehen die Verteidiger ihm früh entgegen
    let rushes = memory?.rush ?? 0
    for (const h of ctx.history) if (h.tIdx !== ctx.self && h.plans[h.tIdx].tactic === 'rush') rushes += 1
    const rushShare = total ? rushes / total : 0
    const aggr: Level = total >= 4 && rushShare > 0.4 && rng.chance(Math.min(0.9, rushShare * s.adapt * 1.3)) ? 2 : s.defAggr
    if (rng.chance(stackChance)) {
      return { tactic: 'stack', sliders: { tempo: 1, ziel: total >= 2 ? favourite : s.stackPref, aggressivitaet: aggr, granaten: s.gran } }
    }
    return { tactic: 'standard', sliders: { tempo: 1, ziel: 'offen', aggressivitaet: aggr, granaten: s.gran } }
  }
}
