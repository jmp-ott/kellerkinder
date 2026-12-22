import { describe, expect, it } from 'vitest'
import { isFloor } from './map'
import { rehearse } from './rehearse'
import { starterBook, type Weg } from './setup'
import { NORDWIND } from './teams'

describe('Trockenübung', () => {
  for (const s of starterBook(NORDWIND.players))
    it(`${s.name}: Die Bombe liegt, Granaten fliegen, niemand läuft durch Wände`, () => {
      const r = rehearse(s, NORDWIND)
      expect(r.plant).toBeGreaterThan(r.go)
      expect(r.plant).toBeLessThan(95)
      expect(r.nades.map((n) => n.kind).sort()).toEqual(['blend', 'rauch'])
      for (const f of r.frames) for (const [x, y] of f.p) expect(isFloor(x, y)).toBe(true)
    })

  it('jeder Weg führt auf den Platz', () => {
    const base = starterBook(NORDWIND.players)[0]
    for (const weg of ['A_unten', 'A_gasse', 'A_mitte', 'B_unten', 'B_gasse', 'B_mitte'] as Weg[])
      for (const sofort of [true, false]) {
        const orders = Object.fromEntries(NORDWIND.players.map((p) => [p.id, { weg, aufgabe: 'nach' as const }]))
        const r = rehearse({ ...base, sofort, ziel: weg[0] as 'A' | 'B', orders }, NORDWIND)
        expect(r.plant, `${weg} ${sofort}`).toBeLessThan(95)
      }
  })

  it('eine selbst gesetzte Rauchstelle zählt', () => {
    const s = { ...starterBook(NORDWIND.players)[0], rauch: { x: 470, y: 428 } }
    expect(rehearse(s, NORDWIND).nades.find((n) => n.kind === 'rauch')).toMatchObject({ x: 470, y: 428 })
  })
})
