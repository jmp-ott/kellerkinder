import { describe, expect, it } from 'vitest'
import { aiEinstudiert, aiPlanner } from './ai'
import { reaction, type LiveControl } from './command'
import { dist, isFloor } from './map'
import { DEFAULT_RULES, Match, type OpenRound } from './match'
import { KRAKEN, NORDWIND, OSTWALL, ROTFUCHS } from './teams'
import type { Site } from './types'
import { DEFAULT_SETTINGS, applyMain, plannerFor } from '../state/tactics'

type Bot = (c: LiveControl, o: OpenRound, mem: Record<string, number | string>) => void

const s = applyMain(DEFAULT_SETTINGS)
const newMatch = (seed: number, opp = KRAKEN) =>
  new Match({
    seed,
    teams: [NORDWIND, opp],
    planners: [plannerFor(s), aiPlanner(opp.style!)],
    buyRules: [s.buyRules, DEFAULT_RULES],
    einstudiert: [s.einstudiert, aiEinstudiert(opp.style!)],
    autoTimeout: [false, true],
  })

function play(bot: Bot | null, n: number) {
  const won = { T: 0, CT: 0 }
  const all = { T: 0, CT: 0 }
  let dur = 0
  for (let seed = 1; seed <= n; seed++)
    for (const opp of [KRAKEN, OSTWALL, ROTFUCHS]) {
      const m = newMatch(seed, opp)
      while (!m.finished) {
        const o = m.openRound()
        const c = bot ? o.live.takeOver(0) : null
        const mem = {}
        while (!o.live.done) {
          if (c) bot!(c, o, mem)
          o.live.step()
        }
        const r = o.close()
        const side = r.tIdx === 0 ? 'T' : 'CT'
        all[side]++
        dur += r.duration
        if (r.winner === 0) won[side]++
      }
    }
  const share = (won.T + won.CT) / (all.T + all.CT)
  return { share, T: won.T / all.T, CT: won.CT / all.CT, dur: dur / (all.T + all.CT) }
}

const ids = (c: LiveControl) => c.own.filter((a) => a.alive).map((a) => a.p.id)

/** Nickt nur alles ab */
const yes: Bot = (c) => c.request && c.answer(true)
/** Liest die Lage: sammelt, geht gemeinsam, blendet kurz vor dem Kampf, verstärkt auf Zuruf */
const smart: Bot = (c, o, mem) => {
  const t = o.live.t
  if (c.request) c.answer(true)
  // Blend auf jeden Gegner, der gleich in Reichweite ist
  const foe = c.enemies.find(
    (e) => e.alive && c.seen.has(e.p.id) && e.blindUntil < t && c.own.some((a) => a.alive && dist(a.x, a.y, e.x, e.y) > 74 && dist(a.x, a.y, e.x, e.y) < 115),
  )
  if (foe && t - Number(mem.blend ?? -9) > 3 && c.throwAt('blend', foe)) mem.blend = t
  if (o.tIdx === 0) {
    const site: Site = o.number % 2 ? 'A' : 'B'
    const stage = site === 'A' ? { x: 50, y: 175 } : { x: 170, y: 298 }
    if (t === 0) c.send(ids(c), stage)
    if (!mem.go && t > 3 && c.own.filter((a) => a.alive).every((a) => dist(a.x, a.y, stage.x, stage.y) < 25)) {
      mem.go = 1
      c.throwAt('rauch', site === 'A' ? { x: 140, y: 62 } : { x: 308, y: 232 })
      c.sendSite(ids(c), site)
    }
  }
}
/** Schickt die Leute einzeln und planlos los */
const wild: Bot = (c, o) => {
  if (o.live.t % 8 !== 0) return
  const list = ids(c)
  const k = (o.live.t / 8) % list.length
  c.sendSite([list[k]], (o.number + k) % 2 ? 'A' : 'B')
}

describe('Runden selbst führen', () => {
  // Jeder Test-Coach einzeln, damit auch ein langsamer Rechner jeden Schritt in der Zeit schafft
  const coaches: Record<string, Bot | null> = { sim: null, nichts: () => {}, ja: yes, klug: smart, wild }
  const share: Record<string, number> = {}
  it.each(Object.keys(coaches))('60 Matches mit Coach „%s“', (name) => {
    share[name] = play(coaches[name], 20).share
    expect(share[name]).toBeGreaterThan(0.2)
  })

  it('gutes Führen lohnt sich, planloses kostet', () => {
    expect(Math.abs(share.nichts - share.sim)).toBeLessThan(0.05)
    expect(share.klug).toBeGreaterThan(share.sim + 0.03)
    expect(share.klug).toBeLessThan(0.75)
    expect(share.wild).toBeLessThan(share.sim)
  })

  it('Befehle bringen Spieler ans Ziel und bleiben im Gang', () => {
    const o = newMatch(3).openRound()
    const c = o.live.takeOver(0)
    const a = c.own[1]
    c.send([a.p.id], { x: 179, y: 120 })
    for (let k = 0; k < 60 && !o.live.done && a.alive; k++) {
      o.live.step()
      expect(isFloor(a.x, a.y)).toBe(true)
      if (a.manual && !a.way.length) break
    }
    if (a.alive) expect(dist(a.x, a.y, 179, 120)).toBeLessThan(3)
  })

  it('wer besser kommuniziert, reagiert schneller', () => {
    const c = newMatch(1).openRound().live.takeOver(0)
    const by = (n: string) => reaction(c.own.find((a) => a.p.nick === n)!)
    expect(by('mrtz')).toBeLessThan(by('brkn'))
  })

  it('Abgeben und Rest simulieren beendet die Runde', () => {
    const m = newMatch(5)
    const o = m.openRound()
    const c = o.live.takeOver(0)
    c.hold(ids(c))
    for (let k = 0; k < 10; k++) o.live.step()
    m.playAll()
    expect(m.finished).toBe(true)
  })
})
