// Vereinfachte Wirtschaft mit drei Kaufregeln.

import type { BuyRules, BuyType, Equip, Level, Player } from './types'

export const ECON = {
  start: 800,
  max: 16000,
  kill: 300,
  win: 3250,
  winBomb: 3500,
  lossBase: 1400,
  lossStep: 500,
  lossMax: 3400,
  plantBonus: 800,
  pistolKit: 650,
  force: 2000,
  full: 4000,
  awpExtra: 2050,
  /** Extra pro Spieler für Granaten: sparsam, normal, viel */
  nades: [0, 200, 400] as const,
}

export const lossBonus = (streak: number) => Math.min(ECON.lossMax, ECON.lossBase + ECON.lossStep * Math.max(0, streak - 1))

const RANK: Record<Equip, number> = { eco: 0, pistol: 1, force: 2, full: 3, awp: 3 }

export interface BuyInput {
  players: Player[]
  money: Record<string, number>
  /** Ausrüstung, die Überlebende aus der letzten Runde mitbringen */
  kept: Record<string, Equip | undefined>
  rules: BuyRules
  roundInHalf: number
  lostPistol: boolean
  lossStreak: number
  granaten: Level
  /** Abweichung vom Kaufplan, etwa nach einem Timeout */
  override?: 'eco' | 'force'
}

export interface BuyResult {
  type: BuyType
  equip: Record<string, Equip>
  spent: Record<string, number>
}

/** Entscheidet, was das Team kauft, und was jeder Spieler dafür ausgibt */
export function decideBuy(input: BuyInput): BuyResult {
  const { players, money, kept, rules } = input
  const equip: Record<string, Equip> = {}
  const spent: Record<string, number> = {}

  if (input.roundInHalf === 1) {
    for (const p of players) {
      spent[p.id] = Math.min(money[p.id], ECON.pistolKit)
      equip[p.id] = 'pistol'
    }
    return { type: 'pistol', equip, spent }
  }

  const nade = ECON.nades[input.granaten]
  const fullCost = ECON.full + nade
  const effective = (p: Player) => (kept[p.id] && RANK[kept[p.id]!] >= 3 ? fullCost : money[p.id])
  const canFull = players.filter((p) => effective(p) >= fullCost).length
  const avg = players.reduce((s, p) => s + money[p.id], 0) / players.length
  // Reiche Spieler kaufen für ärmere mit, wenn die Teamkasse reicht
  const need = players.reduce((s, p) => s + (kept[p.id] && RANK[kept[p.id]!] >= 3 ? 0 : fullCost), 0)
  const pool = players.reduce((s, p) => s + money[p.id], 0)
  const canPool = pool >= need + 1000

  let type: BuyType
  if (canFull >= 4 || canPool) type = 'full'
  else if (rules.forceNachPistole && input.roundInHalf === 2 && input.lostPistol) type = 'force'
  else if (rules.sparenUnter2000 && avg < 2000) type = 'eco'
  else if (rules.sparenUnter2000) {
    // Lohnt sich Sparen? Wenn es nächste Runde für alle reicht, wird gespart.
    const nextAvg = avg + lossBonus(input.lossStreak + 1)
    type = nextAvg >= fullCost && avg < 3200 ? 'eco' : 'force'
  } else type = 'force'
  if (input.override === 'eco') type = 'eco'
  if (input.override === 'force' && type === 'eco') type = 'force'

  const wallet: Record<string, number> = Object.fromEntries(players.map((p) => [p.id, money[p.id]]))
  if (type === 'full') {
    for (const p of players) {
      const k = kept[p.id]
      if (k && RANK[k] >= 3) continue
      while (wallet[p.id] < fullCost) {
        const rich = players.reduce((r, q) => (wallet[q.id] > wallet[r.id] ? q : r))
        const spare = wallet[rich.id] - fullCost
        if (rich === p || spare <= 0) break
        const give = Math.min(spare, fullCost - wallet[p.id])
        wallet[rich.id] -= give
        wallet[p.id] += give
        spent[rich.id] = (spent[rich.id] ?? 0) + give
        spent[p.id] = (spent[p.id] ?? 0) - give
      }
    }
  }

  for (const p of players) {
    const m = wallet[p.id]
    const k = kept[p.id]
    let e: Equip = 'eco'
    let cost = 0
    if (type === 'full' || type === 'force') {
      if (k && RANK[k] >= 3) {
        e = k
        cost = Math.min(m, nade)
      } else if (m >= fullCost && type === 'full') {
        e = 'full'
        cost = fullCost
      } else if (m >= ECON.force + nade / 2) {
        e = 'force'
        cost = ECON.force + nade / 2
      } else if (k) {
        e = k
      } else {
        e = m >= 700 ? 'pistol' : 'eco'
        cost = e === 'pistol' ? 650 : 0
      }
      // Der AWP-Spieler holt sich die AWP, wenn das Geld reicht
      if (p.role === 'awp' && e === 'full') {
        const need = cost + ECON.awpExtra + (rules.awpNurVoll ? 2500 : 0)
        if (m >= need) {
          e = 'awp'
          cost += ECON.awpExtra
        }
      }
    } else {
      e = k ?? 'eco'
    }
    equip[p.id] = e
    spent[p.id] = (spent[p.id] ?? 0) + cost
  }
  return { type, equip, spent }
}
