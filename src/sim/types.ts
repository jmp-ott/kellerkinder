// Grundtypen der Simulation. Kein React, kein PixiJS.

import type { AttackSetup } from './setup'

export type Side = 'T' | 'CT'
export type Site = 'A' | 'B'
export type Role = 'igl' | 'awp' | 'entry' | 'support' | 'lurker'

/** Die zehn sichtbaren Werte, Skala 1 bis 20 */
export interface Attributes {
  aim: number
  reaktion: number
  spielverstaendnis: number
  positionierung: number
  utility: number
  kommunikation: number
  nerven: number
  konstanz: number
  teamplay: number
  fuehrung: number
}

export interface Player {
  id: string
  nick: string
  role: Role
  attrs: Attributes
}

export type AiStyle = 'kraken' | 'rotfuchs' | 'ostwall'

export interface Team {
  id: string
  name: string
  short: string
  players: Player[]
  style?: AiStyle
}

export type AttackTactic = 'rush' | 'default' | 'split' | 'fake'
export type DefenseTactic = 'standard' | 'stack'
export type TacticId = AttackTactic | DefenseTactic

/** Regler in drei Stufen: 0 = wenig, 1 = mittel, 2 = viel */
export type Level = 0 | 1 | 2
export type Target = Site | 'offen'

export interface Sliders {
  tempo: Level
  ziel: Target
  aggressivitaet: Level
  granaten: Level
}

export interface SidePlan {
  tactic: TacticId
  sliders: Sliders
  /** Eigenes Setup aus dem Taktikbuch, nur im Angriff */
  setup?: AttackSetup
}

export interface BuyRules {
  sparenUnter2000: boolean
  forceNachPistole: boolean
  awpNurVoll: boolean
}

/** Ausrüstung eines Spielers in einer Runde */
export type Equip = 'eco' | 'pistol' | 'force' | 'full' | 'awp'
export type BuyType = 'pistol' | 'eco' | 'force' | 'full'

export type EndReason = 'eliminiert' | 'zeit' | 'explodiert' | 'entschaerft'

export type RoundEvent =
  | { t: number; type: 'kill'; killer: string; victim: string; weapon: Equip; trade: boolean; zone: string }
  | { t: number; type: 'plant'; player: string; site: Site }
  | { t: number; type: 'defuse'; player: string }
  | { t: number; type: 'explode' }
  | { t: number; type: 'execute'; team: number; tactic: AttackTactic; site: Site }
  | { t: number; type: 'fake'; team: number; site: Site }
  | { t: number; type: 'stack'; team: number; site: Site; count: number }
  | { t: number; type: 'rotate'; team: number; site: Site; count: number }

/** Ein Bild der Runde: Position und Leben aller zehn Spieler (erst Team 0, dann Team 1) */
export interface Frame {
  t: number
  p: [x: number, y: number, hp: number][]
  bomb?: [x: number, y: number]
}

export interface RoundLog {
  number: number
  /** Welches Team (0 oder 1) in dieser Runde angreift */
  tIdx: 0 | 1
  plans: [SidePlan, SidePlan]
  buys: [BuyType, BuyType]
  equip: Record<string, Equip>
  moneyBefore: Record<string, number>
  /** Geld nach dem Einkauf, also während der Runde */
  moneyBuy: Record<string, number>
  moneyAfter: Record<string, number>
  winner: 0 | 1
  reason: EndReason
  tTarget: Site
  planted: Site | null
  events: RoundEvent[]
  frames: Frame[]
  /** Timeouts vor dieser Runde */
  timeouts?: TimeoutNote[]
  /** Spielstand nach der Runde */
  score: [number, number]
  duration: number
}

/** Was ein Timeout bewirkt */
export interface TimeoutEffect {
  /** Neuer Plan bis zur Halbzeit oder zum Ende */
  attack?: SidePlan
  defense?: SidePlan
  /** Abweichung vom Kaufplan nur in der nächsten Runde */
  buy?: 'eco' | 'force'
  /** Diesem Spieler bist du gefolgt: er spielt etwas besser */
  follow?: string
  /** Diese Spieler wurden übergangen: sie spielen etwas schlechter */
  snub?: string[]
}

export interface TimeoutNote {
  team: 0 | 1
  /** Kurzer Satz für die Ereignisse, etwa „Ihr folgt mrtz“ */
  text: string
}
