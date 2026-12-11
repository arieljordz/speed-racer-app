import { describe, expect, it } from 'vitest'
import { DIFFICULTY } from '../config/gameConfig.js'
import { DifficultyManager } from './DifficultyManager.js'

describe('DifficultyManager', () => {
  it('starts at the configured starting values', () => {
    const d = new DifficultyManager()
    expect(d.speed).toBe(DIFFICULTY.startSpeed)
    expect(d.gapTime).toBe(DIFFICULTY.startGapTime)
    expect(d.doubleChance).toBe(0)
  })

  it('only allows two-car rows after doubleFromDistance', () => {
    const d = new DifficultyManager()
    d.update(DIFFICULTY.doubleFromDistance)
    expect(d.doubleChance).toBe(0)
    d.update(DIFFICULTY.doubleFromDistance + 100)
    expect(d.doubleChance).toBeGreaterThan(0)
  })

  it('gets harder steadily as distance grows', () => {
    const d = new DifficultyManager()
    let prev = { speed: d.speed, gapTime: d.gapTime, doubleChance: d.doubleChance }
    for (let m = 1; m <= DIFFICULTY.rampDistance; m++) {
      d.update(m)
      expect(d.speed).toBeGreaterThanOrEqual(prev.speed)
      expect(d.gapTime).toBeLessThanOrEqual(prev.gapTime)
      expect(d.doubleChance).toBeGreaterThanOrEqual(prev.doubleChance)
      // No sudden jumps: one meter never changes speed by more than 1%.
      expect(d.speed - prev.speed).toBeLessThan(prev.speed * 0.01)
      prev = { speed: d.speed, gapTime: d.gapTime, doubleChance: d.doubleChance }
    }
  })

  it('caps every value at maximum difficulty', () => {
    const d = new DifficultyManager()
    d.update(DIFFICULTY.rampDistance * 10)
    expect(d.speed).toBe(DIFFICULTY.maxSpeed)
    expect(d.gapTime).toBe(DIFFICULTY.minGapTime)
    expect(d.doubleChance).toBe(DIFFICULTY.maxDoubleChance)
    expect(d.progress).toBe(1)
  })
})
