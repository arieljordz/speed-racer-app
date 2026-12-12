import { describe, expect, it } from 'vitest'
import { SCORE } from '../config/gameConfig.js'
import { ScoreManager } from './ScoreManager.js'

describe('ScoreManager', () => {
  it('scores whole meters travelled at cruise', () => {
    const score = new ScoreManager()
    expect(score.total).toBe(0)
    // Many small steps, as the game loop adds them.
    for (let i = 0; i < 129; i++) score.addDistance(SCORE.unitsPerMeter / 10)
    expect(score.total).toBe(12)
  })

  it('does not lose a point to float rounding', () => {
    const score = new ScoreManager()
    for (let i = 0; i < 6000; i++) score.addDistance(SCORE.unitsPerMeter / 60)
    expect(score.total).toBe(100)
  })

  it('scales points by the speed multiplier', () => {
    const score = new ScoreManager()
    score.addDistance(SCORE.unitsPerMeter * 100, 2)
    score.addDistance(SCORE.unitsPerMeter * 100, 0.5)
    expect(score.total).toBe(250)
  })

  it('adds the pass bonus for each car passed', () => {
    const score = new ScoreManager()
    score.addPassedCar()
    score.addPassedCar()
    score.addDistance(SCORE.unitsPerMeter * 100)
    expect(score.carsPassed).toBe(2)
    expect(score.total).toBe(100 + 2 * SCORE.passBonus)
  })

  it('resets', () => {
    const score = new ScoreManager()
    score.addPassedCar()
    score.addDistance(SCORE.unitsPerMeter * 5)
    score.reset()
    expect(score.total).toBe(0)
  })
})
