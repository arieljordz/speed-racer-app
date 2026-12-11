import { describe, expect, it } from 'vitest'
import { WORLD } from '../config/gameConfig.js'
import { computeCanvasScale } from './canvasScale.js'

const ASPECT = WORLD.width / WORLD.height

describe('computeCanvasScale', () => {
  it('keeps the world aspect ratio and fits inside the container', () => {
    for (const [w, h, dpr] of [
      [375, 700, 3],
      [1920, 1000, 1],
      [768, 1024, 2],
      [900, 400, 1.25],
    ]) {
      const size = computeCanvasScale(w, h, dpr)
      expect(size.canvasWidth / size.canvasHeight).toBeCloseTo(ASPECT, 2)
      expect(size.cssWidth).toBeLessThanOrEqual(w + 0.01)
      expect(size.cssHeight).toBeLessThanOrEqual(h + 0.01)
    }
  })

  it('uses a whole-number pixel scale when it wastes little space', () => {
    // 375x700 at 3x: fit is ~2.08 CSS px per unit, 6.25 device px -> 6
    const size = computeCanvasScale(375, 700, 3)
    expect(size.pixelScale).toBe(6)
    expect(size.canvasWidth).toBe(WORLD.width * 6)
  })

  it('falls back to a fractional scale when rounding down would waste too much', () => {
    // fit of 1.9 at 1x would round down to 1x and lose almost half the space
    const size = computeCanvasScale(WORLD.width * 1.9, WORLD.height * 1.9, 1)
    expect(size.pixelScale).toBeCloseTo(1.9)
  })

  it('handles the device pixel ratio so the canvas stays crisp', () => {
    const at1 = computeCanvasScale(360, 640, 1)
    const at2 = computeCanvasScale(360, 640, 2)
    expect(at2.canvasWidth).toBe(at1.canvasWidth * 2)
    expect(at2.cssWidth).toBe(at1.cssWidth)
  })

  it('returns null when there is no space', () => {
    expect(computeCanvasScale(0, 500, 1)).toBeNull()
    expect(computeCanvasScale(500, 0, 2)).toBeNull()
  })
})
