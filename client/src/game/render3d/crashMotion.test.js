import { describe, expect, it } from 'vitest'
import { EFFECTS } from '../config/gameConfig.js'
import { clearance, hopPose, joltPose, knockedOffPose, pushDirection, pushIn, slowMotion, tumblePose, wreckPose } from './crashMotion.js'

const settings = { from: 0.1, to: 0.3, rate: 0.25 }
const times = Array.from({ length: 60 }, (_, i) => i / 40)

describe('slowMotion', () => {
  it('slows time only between the two moments', () => {
    expect(slowMotion(0.05, settings)).toBeCloseTo(0.05)
    expect(slowMotion(0.3, settings)).toBeCloseTo(0.15)
    expect(slowMotion(1.3, settings)).toBeCloseTo(1.15)
  })

  it('never runs backwards', () => {
    for (let i = 1; i < times.length; i++) expect(slowMotion(times[i])).toBeGreaterThan(slowMotion(times[i - 1]))
  })
})

describe('Classic crash', () => {
  it('moves the camera in and all the way back out', () => {
    expect(pushIn(0, 1.4)).toBe(0)
    expect(pushIn(0.4, 1.4)).toBeCloseTo(1)
    expect(pushIn(1.4, 1.4)).toBeCloseTo(0)
  })

  it('starts at rest, and both cars are down before the game-over screen', () => {
    const end = slowMotion(EFFECTS.crashDuration)
    for (const pose of [wreckPose, tumblePose]) {
      const start = pose(0, 1)
      for (const value of Object.values(start)) expect(Math.abs(value)).toBeLessThan(1e-9)
      expect(pose(end, 1).y).toBe(0)
      // Settled: it looks the same from then on.
      expect(pose(end + 1, 1).z).toBeCloseTo(pose(end, 1).z, 1)
    }
  })

  it('mirrors for the other side', () => {
    const right = wreckPose(0.4, 1)
    const left = wreckPose(0.4, -1)
    expect(left.x).toBeCloseTo(-right.x)
    expect(left.yaw).toBeCloseTo(-right.yaw)
    expect(left.y).toBeCloseTo(right.y)
  })
})

describe('race collisions', () => {
  it('keeps a hopping or jolted car exactly over its real position', () => {
    for (const pose of [hopPose, joltPose]) {
      for (const t of times) {
        expect(pose(t, 1).x).toBe(0)
        expect(pose(t, 1).z).toBe(0)
      }
      expect(pose(1, 1)).toEqual({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 })
    }
  })

  it('throws traffic off the road, then lets it go', () => {
    expect(knockedOffPose(0.9, -1).x).toBeLessThan(-100)
    expect(knockedOffPose(1, -1)).toBeNull()
  })

  it('pushes a car away from the one it met', () => {
    expect(pushDirection(100, 70, -1)).toBe(1)
    expect(pushDirection(70, 100, 1)).toBe(-1)
    expect(pushDirection(70, 71, -1)).toBe(-1)
  })
})

describe('clearance', () => {
  it('lifts a turned car just enough to stay on the road', () => {
    expect(clearance(0, 0, 8, 5, 16)).toBeCloseTo(0)
    expect(clearance(0, Math.PI, 8, 5, 16)).toBeCloseTo(0)
    // On its side it stands on its width.
    expect(clearance(0, Math.PI / 2, 8, 5, 16)).toBeCloseTo(3)
  })
})
