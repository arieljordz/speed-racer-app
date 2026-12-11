import { describe, expect, it } from 'vitest'
import { SCORE } from '../config/gameConfig.js'
import { ScoreManager } from './ScoreManager.js'

describe('ScoreManager', () => {
  it('scores whole meters travelled', () => {
    const score = new ScoreManager()
    expect(score.scoreFor(0)).toBe(0)
    expect(score.scoreFor(SCORE.unitsPerMeter * 12.9)).toBe(12)
  })

  it('adds the pass bonus for each car passed', () => {
    const score = new ScoreManager()
    score.addPassedCar()
    score.addPassedCar()
    expect(score.carsPassed).toBe(2)
    expect(score.scoreFor(SCORE.unitsPerMeter * 100)).toBe(100 + 2 * SCORE.passBonus)
  })

  it('resets passed cars', () => {
    const score = new ScoreManager()
    score.addPassedCar()
    score.reset()
    expect(score.scoreFor(0)).toBe(0)
  })
})
