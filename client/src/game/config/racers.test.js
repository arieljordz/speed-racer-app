import { describe, expect, it } from 'vitest'
import { CAR_MAPS, ENEMY_MODELS } from '../render/sprites.js'
import { ENEMY } from './gameConfig.js'
import { DEFAULT_RACER_ID, RACERS, getRacer, isRacerId } from './racers.js'

const HEX = /^#[0-9a-f]{6}$/i

describe('racers', () => {
  it('has unique IDs, names and numbers', () => {
    for (const key of ['id', 'name', 'number']) {
      const values = RACERS.map((racer) => racer[key])
      expect(new Set(values).size).toBe(values.length)
    }
  })

  it('starts with the default racer, which matches the server default', () => {
    expect(RACERS[0].id).toBe(DEFAULT_RACER_ID)
    expect(DEFAULT_RACER_ID).toBe('classic')
  })

  it('gives every racer a sprite of its own and valid colours', () => {
    for (const racer of RACERS) {
      expect(CAR_MAPS[racer.model]).toBeDefined()
      expect(ENEMY_MODELS).not.toContain(racer.model)
      // The roof roundel is what sets racers apart from traffic.
      expect(CAR_MAPS[racer.model].join('')).toContain('OO')
      for (const color of Object.values(racer.colors)) expect(color).toMatch(HEX)
      expect(racer.name).toBeTruthy()
      expect(racer.tagline).toBeTruthy()
    }
  })

  it('never puts a roundel on traffic', () => {
    for (const model of ENEMY_MODELS) expect(CAR_MAPS[model].join('')).not.toContain('O')
  })

  it('only avoids real traffic colours, leaving at least two', () => {
    for (const racer of RACERS) {
      for (const color of racer.trafficAvoid) expect(ENEMY.colors).toContain(color)
      expect(ENEMY.colors.length - racer.trafficAvoid.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('falls back to the default racer for unknown IDs', () => {
    expect(getRacer('veteran').name).toBe('Ironsides')
    for (const id of ['mystery', undefined, null, 42]) {
      expect(getRacer(id).id).toBe(DEFAULT_RACER_ID)
      expect(isRacerId(id)).toBe(false)
    }
  })
})
