import { describe, expect, it } from 'vitest'
import { ROAD } from '../config/gameConfig.js'
import { Road, hash01, sceneryAt } from './Road.js'

describe('Road', () => {
  it('accumulates distance from speed and interpolates between steps', () => {
    const road = new Road()
    road.update(0.5, 100)
    road.update(0.5, 100)
    expect(road.distance).toBe(100)
    expect(road.renderDistance(0.5)).toBe(75)
    road.reset()
    expect(road.distance).toBe(0)
  })
})

describe('roadside scenery', () => {
  it('is stable: the same slot always holds the same item', () => {
    for (let k = -50; k < 50; k++) {
      expect(sceneryAt(k, 0)).toBe(sceneryAt(k, 0))
      expect(sceneryAt(k, 1)).toBe(sceneryAt(k, 1))
    }
  })

  it('hashes to values in [0, 1)', () => {
    for (let n = -1000; n < 1000; n++) {
      const h = hash01(n)
      expect(h).toBeGreaterThanOrEqual(0)
      expect(h).toBeLessThan(1)
    }
  })

  it('places trees, bushes, rocks and gaps in roughly the configured mix', () => {
    const counts = { tree: 0, bush: 0, rock: 0, none: 0 }
    const slots = 4000
    for (let k = 0; k < slots; k++) counts[sceneryAt(k, 0) ?? 'none']++
    expect(counts.tree / slots).toBeCloseTo(ROAD.treeChance, 1)
    expect(counts.bush / slots).toBeCloseTo(ROAD.bushChance, 1)
    expect(counts.rock / slots).toBeCloseTo(ROAD.rockChance, 1)
    expect(counts.none).toBeGreaterThan(0)
  })
})
