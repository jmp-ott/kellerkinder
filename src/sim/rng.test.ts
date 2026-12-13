import { describe, expect, it } from 'vitest'
import { createRng } from './rng'

describe('Zufall mit Seed', () => {
  it('liefert bei gleichem Seed dieselbe Folge', () => {
    const a = createRng(42)
    const b = createRng(42)
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next())
  })

  it('bleibt zwischen 0 und 1', () => {
    const r = createRng(7)
    for (let i = 0; i < 1000; i++) {
      const x = r.next()
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
  })
})
