import { describe, expect, it } from 'vitest'
import { aiEinstudiert, aiPlanner, simplePlanner } from './ai'
import { snapToFloor, walkPath } from './command'
import { EDGES, NODES, SPOTS, clearLine, inCover, isFloor, seeLine } from './map'
import { DEFAULT_RULES, simulateMatch } from './match'
import { AI_TEAMS, NORDWIND } from './teams'

describe('Map Hafen', () => {
  it('alle Bereiche und Plätze liegen in den Gängen', () => {
    for (const n of Object.values(NODES)) expect(isFloor(n.x, n.y, 4), n.name).toBe(true)
    for (const [k, s] of Object.entries(SPOTS)) expect(isFloor(s.x, s.y, 4), k).toBe(true)
  })

  it('kein Weg zwischen zwei Bereichen führt durch eine Wand', () => {
    for (const [a, b] of EDGES) {
      const p = NODES[a]
      const q = NODES[b]
      for (let k = 0; k <= 50; k++) {
        const x = p.x + ((q.x - p.x) * k) / 50
        const y = p.y + ((q.y - p.y) * k) / 50
        expect(isFloor(x, y, 8), `${p.name} nach ${q.name}`).toBe(true)
      }
    }
  })

  it('jeder Punkt der Karte ist mit einem Befehl erreichbar', () => {
    const from = NODES.TS
    for (let x = 44; x < 660; x += 13)
      for (let y = 44; y < 600; y += 13) {
        const to = snapToFloor(x, y)
        let p = { x: from.x, y: from.y }
        for (const q of walkPath(from, to)) {
          expect(clearLine(p.x, p.y, q.x, q.y), `nach ${to.x}, ${to.y}`).toBe(true)
          p = q
        }
        expect(p).toMatchObject(to)
      }
  })

  it('über niedrige Deckung sieht man hinweg, dahinter ist man geschützt', () => {
    // A1 steht hinter der Betonsperre, der Angreifer kommt vom Kranaufgang
    expect(clearLine(51, 156, 51, 205)).toBe(false)
    expect(seeLine(51, 156, 51, 205)).toBe(true)
    expect(inCover(51, 156, 51, 205)).toBe(true)
    expect(inCover(51, 205, 51, 156)).toBe(false)
    expect(seeLine(188, 250, 326, 250)).toBe(false)
  })

  it('kein Spieler läuft im Match durch eine Wand', () => {
    let checked = 0
    for (const opp of AI_TEAMS)
      for (let seed = 1; seed <= 8; seed++) {
        const m = simulateMatch({
          seed,
          teams: [NORDWIND, opp],
          planners: [simplePlanner, aiPlanner(opp.style!)],
          buyRules: [DEFAULT_RULES, DEFAULT_RULES],
          einstudiert: [{}, aiEinstudiert(opp.style!)],
        })
        for (const r of m.rounds)
          r.frames.forEach((f, k) =>
            f.p.forEach(([x, y, hp], i) => {
              if (hp <= 0) return
              checked++
              if (!isFloor(x, y)) throw new Error(`Runde ${r.number}, t=${f.t}: Spieler in der Wand bei ${x}, ${y}`)
              // Auch zwischen zwei Bildern, so wie der Viewer überblendet
              const n = r.frames[k + 1]?.p[i]
              if (n && n[2] > 0 && !isFloor((x + n[0]) / 2, (y + n[1]) / 2))
                throw new Error(`Runde ${r.number}, t=${f.t}: Laufweg durch die Wand bei ${x}, ${y}`)
            }),
          )
      }
    expect(checked).toBeGreaterThan(10000)
  }, 30000)
})
