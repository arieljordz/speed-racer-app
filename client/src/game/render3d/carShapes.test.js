import { Color } from 'three'
import { describe, expect, it } from 'vitest'
import { RACERS } from '../config/racers.js'
import { CAR_BOX, CAR_MODELS } from '../render/sprites.js'
import { buildCar, buildWheel, carPalette } from './carShapes.js'
import { painted } from './PartBuilder.js'

const bounds = (geometry) => {
  geometry.computeBoundingBox()
  return geometry.boundingBox
}

describe('3D cars', () => {
  it.each(Object.keys(CAR_MODELS))('%s fills the same footprint as its 2D sprite', (model) => {
    const { min, max } = bounds(buildCar(model))
    // Like the sprite, only trim (spoiler, bumper) may stick out slightly.
    expect(max.x).toBeLessThanOrEqual(CAR_BOX.width / 2)
    expect(min.x).toBeGreaterThanOrEqual(-CAR_BOX.width / 2)
    expect(Math.abs(min.z + CAR_BOX.height / 2)).toBeLessThanOrEqual(1)
    expect(Math.abs(max.z - CAR_BOX.height / 2)).toBeLessThanOrEqual(1)
    // Stands on its wheels, not in the road, and is a sensible height.
    expect(min.y).toBeGreaterThan(0.5)
    expect(max.y).toBeGreaterThan(9)
    expect(max.y).toBeLessThan(18)
  })

  it.each(Object.keys(CAR_MODELS))('%s has only valid numbers', (model) => {
    const geometry = buildCar(model)
    for (const name of ['position', 'normal', 'outlineNormal']) {
      expect(geometry.getAttribute(name).array.every(Number.isFinite), name).toBe(true)
    }
  })

  it('paints cars without copying the heavy geometry', () => {
    const model = buildCar('sedan')
    const red = painted(model, carPalette({ body: '#ff0000' }))
    const blue = painted(model, carPalette({ body: '#0000ff' }))
    expect(red.getAttribute('position')).toBe(blue.getAttribute('position'))
    const first = (geometry) => new Color().fromBufferAttribute(geometry.getAttribute('color'), 0).getHexString()
    expect(first(red)).toBe('ff0000')
    expect(first(blue)).toBe('0000ff')
  })

  it('has a shape and a full palette for every racer', () => {
    for (const racer of RACERS) {
      expect(CAR_MODELS[racer.model].racer, racer.id).toBe(true)
      for (const color of Object.values(carPalette(racer.colors))) expect(color).toMatch(/^#[0-9a-f]{6}$/)
    }
  })

  it('makes wheels that are round and stand on the road', () => {
    const { min, max } = bounds(buildWheel())
    expect(max.y - min.y).toBeCloseTo(max.z - min.z, 0)
  })
})
