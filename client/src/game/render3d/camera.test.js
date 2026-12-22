import { describe, expect, it } from 'vitest'
import { ENEMY, RENDER3D, ROAD, WORLD } from '../config/gameConfig.js'
import { cameraPose, groundDepth, groundScreenY, sceneX, sceneZ } from './camera.js'

const pose = cameraPose()

describe('3D camera', () => {
  it('maps the world onto the ground around the road centre', () => {
    expect(sceneX(WORLD.width / 2)).toBe(0)
    expect(sceneZ(WORLD.height)).toBe(0)
    expect(sceneZ(0)).toBe(-WORLD.height)
  })

  it('puts the near edge of the world at the bottom of the picture', () => {
    expect(groundScreenY(WORLD.height, pose)).toBeCloseTo(1, 5)
  })

  it('shows the whole road and both kerbs at the near edge', () => {
    // Half the picture's width at the near edge's depth.
    const depth = groundDepth(WORLD.height, pose)
    const half = depth * Math.tan((pose.fov * Math.PI) / 360) * (WORLD.width / WORLD.height)
    expect(half).toBeCloseTo(RENDER3D.camera.nearHalfWidth, 5)
    expect(half).toBeGreaterThan(ROAD.width / 2 + ROAD.kerbWidth)
  })

  it('gives the simulated road most of the picture, nearer things lower down', () => {
    const far = groundScreenY(0, pose)
    expect(far).toBeGreaterThan(0)
    expect(far).toBeLessThan(0.4)
    expect(groundScreenY(200, pose)).toBeGreaterThan(groundScreenY(100, pose))
  })

  it('hides traffic in solid haze where it appears, and clears soon after', () => {
    const { fullY, startY } = RENDER3D.haze
    // Cars spawn just above the world, their near end at y = 0 or beyond.
    expect(fullY).toBeGreaterThan(-ENEMY.height)
    expect(fullY).toBeLessThanOrEqual(0)
    expect(groundDepth(fullY, pose)).toBeGreaterThan(groundDepth(startY, pose))
    // Most of the road ahead must stay clear, so traffic is seen in time.
    expect(startY).toBeLessThan(WORLD.height * 0.2)
  })
})
