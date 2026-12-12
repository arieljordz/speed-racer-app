import { describe, expect, it } from 'vitest'
import { ENEMY, PLAYER } from '../config/gameConfig.js'
import { CAR_BOX, CAR_MODELS, ENEMY_MODELS, TREAD_FRAMES, paintCar, paintScenery, pixelScaleOf, scenerySize } from './sprites.js'

/** A stand-in 2D context that records calls, so drawing runs without a browser. */
function recordingContext(transform = { a: 1, b: 0 }) {
  const calls = []
  const ctx = new Proxy(
    { calls, getTransform: () => transform },
    {
      get(target, prop) {
        if (prop in target) return target[prop]
        return (...args) => calls.push([prop, ...args])
      },
      set(target, prop, value) {
        target[prop] = value
        return true
      },
    },
  )
  return ctx
}

const inBand = ([y0, y1]) => y0 >= 0 && y1 <= CAR_BOX.height && y0 < y1

describe('cartoon cars', () => {
  it('match the size of the player and enemy cars', () => {
    expect(CAR_BOX).toEqual({ width: PLAYER.width, height: PLAYER.height })
    expect(CAR_BOX).toEqual({ width: ENEMY.width, height: ENEMY.height })
  })

  it('describe every model inside the car box', () => {
    for (const model of Object.values(CAR_MODELS)) {
      expect(model.bodyX).toBeGreaterThanOrEqual(0)
      expect(model.bodyX + model.bodyW).toBeLessThanOrEqual(CAR_BOX.width)
      for (const key of ['windshield', 'roof', 'rearWindow', 'bed', 'lightBar', 'roofBand']) {
        if (model[key]) expect(inBand(model[key])).toBe(true)
      }
    }
  })

  it('has a model for every enemy type, and only racers carry the roundel', () => {
    for (const name of ENEMY_MODELS) {
      expect(CAR_MODELS[name]).toBeDefined()
      expect(CAR_MODELS[name].racer).toBeFalsy()
    }
  })

  it('paints every model and tread frame without a real canvas', () => {
    for (const name of Object.keys(CAR_MODELS)) {
      for (let frame = 0; frame < TREAD_FRAMES; frame++) {
        const ctx = recordingContext()
        paintCar(ctx, name, { body: '#2ec4ff', stripe: '#ffffff', accent: '#ffd23f' }, frame)
        expect(ctx.calls.some(([fn]) => fn === 'fill')).toBe(true)
        expect(ctx.calls.some(([fn]) => fn === 'stroke')).toBe(true)
      }
    }
  })

  it('moves the tyre treads between frames', () => {
    const treads = (frame) => {
      const ctx = recordingContext()
      paintCar(ctx, 'sedan', { body: '#ff4d4d' }, frame)
      return JSON.stringify(ctx.calls.filter(([fn]) => fn === 'fillRect'))
    }
    expect(treads(0)).not.toBe(treads(1))
    expect(treads(0)).toBe(treads(TREAD_FRAMES))
  })
})

describe('scenery', () => {
  it('has a size and paints for every kind', () => {
    for (const kind of ['tree', 'bush', 'rock']) {
      expect(scenerySize(kind).width).toBeGreaterThan(0)
      const ctx = recordingContext()
      paintScenery(ctx, kind)
      expect(ctx.calls.length).toBeGreaterThan(0)
    }
  })
})

describe('pixelScaleOf', () => {
  it('reads the scale from the transform, including rotation', () => {
    expect(pixelScaleOf(recordingContext({ a: 3, b: 0 }))).toBe(3)
    const angle = 0.1
    expect(pixelScaleOf(recordingContext({ a: 2 * Math.cos(angle), b: 2 * Math.sin(angle) }))).toBe(2)
  })

  it('quantises the scale and never goes below 1', () => {
    expect(pixelScaleOf(recordingContext({ a: 2.33, b: 0 }))).toBe(2.25)
    expect(pixelScaleOf(recordingContext({ a: 0.4, b: 0 }))).toBe(1)
    expect(pixelScaleOf({})).toBe(1)
  })
})
