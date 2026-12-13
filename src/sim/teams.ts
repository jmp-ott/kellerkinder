// Die vier Teams des Prototyps. Alle Namen sind erfunden.

import type { Attributes, Player, Role, Team } from './types'

type Werte = [aim: number, reaktion: number, sv: number, pos: number, util: number, komm: number, nerven: number, konstanz: number, teamplay: number, fuehrung: number]

const attrs = (w: Werte): Attributes => ({
  aim: w[0],
  reaktion: w[1],
  spielverstaendnis: w[2],
  positionierung: w[3],
  utility: w[4],
  kommunikation: w[5],
  nerven: w[6],
  konstanz: w[7],
  teamplay: w[8],
  fuehrung: w[9],
})

const player = (team: string, nick: string, role: Role, w: Werte): Player => ({ id: `${team}:${nick}`, nick, role, attrs: attrs(w) })

// Nordwind: Werte nach dem Entwurf 2-Kader (kalle) und passend zu den Sternen der anderen
export const NORDWIND: Team = {
  id: 'nordwind',
  name: 'Nordwind',
  short: 'NORDWIND',
  players: [
    player('nordwind', 'mrtz', 'igl', [11, 11, 15, 13, 13, 15, 13, 13, 14, 16]),
    player('nordwind', 'kalle', 'awp', [16, 15, 9, 13, 7, 8, 13, 10, 11, 5]),
    player('nordwind', 'f1nn', 'entry', [13, 15, 9, 9, 9, 10, 10, 9, 11, 6]),
    player('nordwind', 'jojo', 'support', [10, 10, 12, 11, 14, 13, 10, 12, 15, 9]),
    player('nordwind', 'brkn', 'lurker', [12, 12, 12, 13, 8, 7, 12, 8, 8, 6]),
  ],
}

// Kraken: etwa gleich stark, stellt sich gern auf einen Platz und passt sich schnell an
export const KRAKEN: Team = {
  id: 'kraken',
  name: 'Kraken Collective',
  short: 'KRAKEN',
  style: 'kraken',
  players: [
    player('kraken', 'krk', 'igl', [12, 12, 16, 13, 12, 15, 12, 13, 13, 16]),
    player('kraken', 'vex', 'awp', [16, 15, 11, 14, 8, 10, 12, 12, 11, 6]),
    player('kraken', 'ozzy', 'entry', [14, 15, 10, 10, 10, 11, 11, 10, 11, 6]),
    player('kraken', 'nils', 'support', [12, 11, 13, 12, 14, 13, 11, 12, 14, 9]),
    player('kraken', 'tmo', 'lurker', [12, 12, 12, 12, 9, 10, 12, 11, 10, 7]),
  ],
}

// Rotfuchs: klar stärker, spielt aggressiv und schnell
export const ROTFUCHS: Team = {
  id: 'rotfuchs',
  name: 'Rotfuchs',
  short: 'ROTFUCHS',
  style: 'rotfuchs',
  players: [
    player('rotfuchs', 'rasko', 'igl', [14, 14, 16, 14, 13, 15, 14, 13, 14, 16]),
    player('rotfuchs', 'fux', 'awp', [18, 17, 12, 14, 9, 11, 15, 12, 12, 7]),
    player('rotfuchs', 'zündi', 'entry', [16, 18, 11, 12, 11, 12, 14, 11, 13, 8]),
    player('rotfuchs', 'melo', 'support', [13, 13, 14, 13, 16, 14, 13, 13, 15, 10]),
    player('rotfuchs', 'tyr', 'lurker', [15, 15, 14, 15, 11, 10, 14, 12, 11, 8]),
  ],
}

// Ostwall: etwas schwächer, spielt langsam und abwartend
export const OSTWALL: Team = {
  id: 'ostwall',
  name: 'Ostwall',
  short: 'OSTWALL',
  style: 'ostwall',
  players: [
    player('ostwall', 'graf', 'igl', [10, 9, 14, 12, 12, 13, 11, 13, 12, 14]),
    player('ostwall', 'bolle', 'awp', [13, 12, 9, 13, 7, 8, 11, 12, 10, 5]),
    player('ostwall', 'henni', 'entry', [11, 12, 8, 9, 9, 9, 10, 10, 10, 5]),
    player('ostwall', 'mats', 'support', [9, 9, 11, 11, 13, 12, 10, 12, 13, 8]),
    player('ostwall', 'wendt', 'lurker', [10, 10, 11, 12, 8, 8, 11, 11, 9, 6]),
  ],
}

export const AI_TEAMS = [KRAKEN, ROTFUCHS, OSTWALL]

/** Durchschnitt aller Werte eines Teams, für Tests und Anzeigen */
export function teamAverage(team: Team): number {
  let sum = 0
  let n = 0
  for (const p of team.players)
    for (const v of Object.values(p.attrs)) {
      sum += v
      n++
    }
  return sum / n
}

const ROLES: Role[] = ['igl', 'awp', 'entry', 'support', 'lurker']

/** Gleichmäßiges Testteam: alle Werte auf einer Stufe */
export function makeTestTeam(id: string, level: number): Team {
  return {
    id,
    name: id,
    short: id.toUpperCase(),
    players: ROLES.map((role, i) => player(id, `${id}${i + 1}`, role, Array(10).fill(level) as Werte)),
  }
}
