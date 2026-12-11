import { describe, expect, it } from 'vitest'
import { ENEMY, PLAYER } from '../config/gameConfig.js'
import { CAR_MAPS, ENEMY_MODELS, SCENERY_MAPS } from './sprites.js'

const PALETTE_KEYS = new Set(['.', 'B', 'D', 'S', 'A', 'P', 'Y', 'O', 'W', 'T', 'K', 'L', 'R', 'G', 'H', 'N', 'F'])

function expectRectangular(map) {
  const width = map[0].length
  for (const row of map) expect(row).toHaveLength(width)
  for (const char of map.join('')) expect(PALETTE_KEYS.has(char)).toBe(true)
}

describe('sprites', () => {
  it('has rectangular car maps that scale evenly to the car size', () => {
    for (const map of Object.values(CAR_MAPS)) {
      expectRectangular(map)
      // Whole-number scaling keeps the pixel art crisp.
      expect(PLAYER.width % map[0].length).toBe(0)
      expect(PLAYER.height % map.length).toBe(0)
      expect(ENEMY.width % map[0].length).toBe(0)
      expect(ENEMY.height % map.length).toBe(0)
    }
  })

  it('has a map for every enemy model', () => {
    for (const model of ENEMY_MODELS) expect(CAR_MAPS[model]).toBeDefined()
  })

  it('has rectangular scenery maps', () => {
    for (const map of Object.values(SCENERY_MAPS)) expectRectangular(map)
  })
})
