// Deine Taktik-Einstellungen: im Browser gespeichert.

import { fixedPlanner } from '../sim/ai'
import type { Planner } from '../sim/match'
import type { Einstudiert } from '../sim/practice'
import type { AiStyle, AttackTactic, BuyRules, DefenseTactic, Sliders } from '../sim/types'

export interface TacticSettings {
  attack: { tactic: AttackTactic; sliders: Sliders }
  defense: { tactic: DefenseTactic; sliders: Sliders }
  buyRules: BuyRules
  einstudiert: Einstudiert
}

// Startwerte wie im Entwurf 3-Taktik
export const DEFAULT_SETTINGS: TacticSettings = {
  attack: { tactic: 'rush', sliders: { tempo: 2, ziel: 'B', aggressivitaet: 1, granaten: 1 } },
  defense: { tactic: 'standard', sliders: { tempo: 1, ziel: 'offen', aggressivitaet: 1, granaten: 1 } },
  buyRules: { sparenUnter2000: true, forceNachPistole: true, awpNurVoll: false },
  einstudiert: { rush: 90, default: 75, split: 40, fake: 20, standard: 75, stack: 60 },
}

const KEY = 'kellerkinder.taktik.v1'

export function loadSettings(): TacticSettings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return DEFAULT_SETTINGS
    const s = JSON.parse(raw) as Partial<TacticSettings>
    return {
      attack: { ...DEFAULT_SETTINGS.attack, ...s.attack, sliders: { ...DEFAULT_SETTINGS.attack.sliders, ...s.attack?.sliders } },
      defense: { ...DEFAULT_SETTINGS.defense, ...s.defense, sliders: { ...DEFAULT_SETTINGS.defense.sliders, ...s.defense?.sliders } },
      buyRules: { ...DEFAULT_SETTINGS.buyRules, ...s.buyRules },
      einstudiert: { ...DEFAULT_SETTINGS.einstudiert, ...s.einstudiert },
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveSettings(s: TacticSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // Privater Modus oder voller Speicher: dann eben nur für diese Sitzung
  }
}

export const plannerFor = (s: TacticSettings): Planner => fixedPlanner(s.attack, s.defense)

/** Kurzform für die Startseite, etwa „Rush auf B · Standard“ */
export function summary(s: TacticSettings): string {
  const name = { rush: 'Rush', default: 'Default', split: 'Split', fake: 'Fake' }[s.attack.tactic]
  const ziel = s.attack.sliders.ziel === 'offen' ? 'offen' : `auf ${s.attack.sliders.ziel}`
  const def = s.defense.tactic === 'stack' ? `Stack ${s.defense.sliders.ziel === 'offen' ? '' : `auf ${s.defense.sliders.ziel}`}`.trim() : 'Standard'
  return `${name} ${ziel} · ${def}`
}

/** Was über eure letzten Matches bekannt ist, aus der Saison */
export interface History {
  matches: number
  favourite: 'A' | 'B'
  favMatches: number
  /** Anteil der Angriffe auf den Lieblingsplatz, 0,5 bis 1 */
  share: number
}

/**
 * Wie leicht ihr auszurechnen seid, 0 bis 100.
 * Aus den Einstellungen und, sobald es sie gibt, aus euren letzten Matches.
 */
export function predictability(s: TacticSettings, h?: History): { value: number; level: 'Niedrig' | 'Mittel' | 'Hoch'; text: string } {
  let v = 25
  const fixed = s.attack.sliders.ziel !== 'offen'
  if (fixed) v += 35
  if (s.attack.tactic === 'rush') v += 15
  if (s.attack.tactic === 'default') v -= 10
  if (s.attack.tactic === 'fake') v -= 5
  if (s.defense.tactic === 'stack' && s.defense.sliders.ziel !== 'offen') v += 10
  const past = h && h.matches >= 2 ? Math.round(((h.share - 0.5) / 0.5) * 100) : null
  if (past !== null) v = Math.round(0.5 * v + 0.5 * past)
  v = Math.max(5, Math.min(95, v))
  const level = v >= 60 ? 'Hoch' : v >= 35 ? 'Mittel' : 'Niedrig'
  let text: string
  if (h && past !== null && h.share >= 0.65)
    text = `${
      h.favMatches === h.matches ? `In allen ${h.matches} ${h.matches < 5 ? 'bisherigen' : 'letzten'} Matches` : `In ${h.favMatches} der ${h.matches < 5 ? 'bisherigen' : 'letzten'} ${h.matches} Matches`
    } habt ihr vor allem ${h.favourite} angegriffen. Die Gegner stellen sich darauf ein.`
  else if (h && past !== null) text = `In den letzten ${h.matches} Matches habt ihr A und B gemischt. Das macht euch schwer lesbar.`
  else if (fixed) text = `Jede Runde geht es auf ${s.attack.sliders.ziel}. Die Gegner merken das und stellen sich darauf ein.`
  else text = 'Mit „Offen“ entscheidet mrtz in jeder Runde neu. Das ist schwer auszurechnen.'
  return { value: v, level, text }
}

const STYLE_TEXT: Record<AiStyle, string> = {
  kraken:
    'Kraken stellt gern drei Spieler auf einen Platz, solange sie nichts über euch wissen meist auf A. Wer stur A angreift, läuft hinein. Sie merken sich schnell, wohin ihr geht.',
  rotfuchs:
    'Rotfuchs rusht oft, am liebsten auf B, und verteidigt aggressiv weit vorn. Ein ruhiger Angriff kommt besser durch als ein Rush, ein Stack auf B fängt ihren Rush ab.',
  ostwall: 'Ostwall spielt langsam, greift gern A an und steht in der Verteidigung zurückhaltend. Ein schneller Angriff auf B erwischt sie am ehesten.',
}

/** Was der Gegner über eure Angriffe weiß, als Satz */
export function knowledgeText(name: string, memory?: { A: number; B: number; rush?: number }): string | null {
  if (!memory) return null
  const total = memory.A + memory.B
  if (total < 2) return null
  const fav = memory.A >= memory.B ? 'A' : 'B'
  const share = Math.max(memory.A, memory.B) / total
  const rushy = (memory.rush ?? 0) / total > 0.5
  const site = share < 0.6 ? `${name} hat gesehen, dass ihr A und B mischt` : `${name} hat gesehen, dass ihr meistens auf ${fav} geht, und wird dort stapeln`
  return rushy ? `${site}. Weil ihr oft rusht, werden sie euch früh entgegengehen.` : `${site}.`
}

/** Ein Satz des Analysten über den Gegner */
export function analystNote(style: AiStyle | undefined, name?: string, memory?: { A: number; B: number; rush?: number }): string {
  const base = style ? STYLE_TEXT[style] : 'Über diesen Gegner wissen wir noch wenig.'
  const know = name ? knowledgeText(name, memory) : null
  return know ? `${base} ${know}` : base
}
