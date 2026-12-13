// Deutsche Texte zu den Ereignissen einer Runde.

import type { AttackTactic, BuyType, EndReason, Equip, RoundEvent, Team, TacticId } from './types'

export const TACTIC_NAME: Record<TacticId, string> = {
  rush: 'Rush',
  default: 'Default',
  split: 'Split',
  fake: 'Fake',
  standard: 'Standard',
  stack: 'Stack',
}

export const BUY_NAME: Record<BuyType, string> = {
  pistol: 'Pistolenrunde',
  eco: 'Eco',
  force: 'Force-Buy',
  full: 'Voll gekauft',
}

export const WEAPON_NAME: Record<Equip, string> = {
  eco: 'Pistole',
  pistol: 'Pistole',
  force: 'MP',
  full: 'Gewehr',
  awp: 'AWP',
}

export const REASON_TEXT: Record<EndReason, string> = {
  eliminiert: 'alle Gegner ausgeschaltet',
  zeit: 'Zeit abgelaufen',
  explodiert: 'Bombe explodiert',
  entschaerft: 'Bombe entschärft',
}

const ATTACK_TEXT: Record<AttackTactic, (site: string) => string> = {
  rush: (s) => `rusht ${s}`,
  default: (s) => `geht auf ${s}`,
  split: (s) => `nimmt ${s} von zwei Seiten`,
  fake: (s) => `greift ${s} an`,
}

/** Spielzeit wie auf der Uhr: 1:55 zählt rückwärts */
export function clock(t: number): string {
  const left = Math.max(0, Math.ceil(115 - t))
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
}

const nick = (id: string) => id.split(':')[1] ?? id

export function eventText(e: RoundEvent, teams: [Team, Team]): string {
  switch (e.type) {
    case 'kill':
      return `${nick(e.killer)} erledigt ${nick(e.victim)} · ${WEAPON_NAME[e.weapon]}${e.trade ? ' · Trade' : ''}`
    case 'plant':
      return `${nick(e.player)} legt die Bombe auf ${e.site}`
    case 'defuse':
      return `${nick(e.player)} entschärft die Bombe`
    case 'explode':
      return 'Bombe explodiert'
    case 'execute':
      return `${teams[e.team].name} ${ATTACK_TEXT[e.tactic](e.site)} · Taktik ${TACTIC_NAME[e.tactic]}`
    case 'fake':
      return `${teams[e.team].name} macht Druck auf ${e.site}`
    case 'stack':
      return `${teams[e.team].name} stellt ${e.count === 3 ? 'drei' : e.count} Spieler auf ${e.site}`
    case 'rotate':
      return `${teams[e.team].name} rotiert mit ${e.count === 1 ? 'einem Spieler' : `${e.count} Spielern`} nach ${e.site}`
  }
}
