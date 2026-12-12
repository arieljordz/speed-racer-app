import { describe, expect, it } from 'vitest'
import { RULES } from '../src/config/gameRules.js'
import {
  checkRunPlausibility,
  durationRange,
  expectedDuration,
  maxCarsPassed,
  pointsRange,
} from '../src/services/scoreValidation.js'

/**
 * Simulates the client's fixed-timestep loop (1/60 s): speed is set from
 * the whole meters travelled, as in DifficultyManager.
 */
function simulateDuration(targetMeters) {
  const step = 1 / 60
  let units = 0
  let time = 0
  while (units / RULES.unitsPerMeter < targetMeters) {
    const meters = Math.floor(units / RULES.unitsPerMeter)
    const progress = Math.min(1, meters / RULES.rampDistance)
    const speed = RULES.startSpeed + (RULES.maxSpeed - RULES.startSpeed) * progress
    units += speed * step
    time += step
  }
  return time
}

describe('expectedDuration', () => {
  it('is zero at the start and grows with distance', () => {
    expect(expectedDuration(0)).toBe(0)
    let previous = 0
    for (let m = 100; m <= 10_000; m += 100) {
      const t = expectedDuration(m)
      expect(t).toBeGreaterThan(previous)
      previous = t
    }
  })

  it('matches a simulation of the game loop', () => {
    for (const meters of [50, 500, 2000, 4000, 6000, 12_000]) {
      const simulated = simulateDuration(meters)
      expect(Math.abs(expectedDuration(meters) - simulated)).toBeLessThan(simulated * 0.01 + 0.05)
    }
  })
})

describe('durationRange', () => {
  it('brackets the cruise time', () => {
    for (const meters of [100, 2000, 9000]) {
      const { min, max } = durationRange(meters)
      expect(min).toBeLessThan(expectedDuration(meters))
      expect(max).toBeCloseTo(expectedDuration(meters) * 2, 1)
    }
  })
})

describe('maxCarsPassed', () => {
  it('is zero before the first row can arrive', () => {
    expect(maxCarsPassed(0)).toBe(0)
    expect(maxCarsPassed(10)).toBe(0)
  })

  it('allows a wall of laneCount - 1 cars per row', () => {
    expect(maxCarsPassed(1000)).toBeGreaterThan(0)
    expect(maxCarsPassed(1000) % (RULES.laneCount - 1)).toBe(0)
  })
})

describe('checkRunPlausibility', () => {
  const run = (distance, carsPassed, duration = expectedDuration(distance)) => ({
    score: distance + carsPassed * RULES.passBonus,
    distance,
    carsPassed,
    duration,
  })

  it('accepts runs the game can produce', () => {
    for (const distance of [0, 15, 200, 3000, 9000]) {
      expect(checkRunPlausibility(run(distance, Math.min(5, maxCarsPassed(distance))))).toBeNull()
    }
  })

  it('accepts small timing differences', () => {
    const genuine = run(2000, 10)
    expect(checkRunPlausibility({ ...genuine, duration: genuine.duration * 1.05 })).toBeNull()
    expect(checkRunPlausibility({ ...genuine, duration: genuine.duration * 0.95 })).toBeNull()
  })

  it('rejects a score that does not match the formula', () => {
    expect(checkRunPlausibility({ ...run(1000, 3), score: 5000 })).toMatch(/score/)
  })

  it('rejects impossible car counts', () => {
    const carsPassed = maxCarsPassed(500) + 1
    expect(checkRunPlausibility(run(500, carsPassed))).toMatch(/cars/)
  })

  it('rejects runs faster than full boost or slower than full brake', () => {
    const { min, max } = durationRange(3000)
    expect(checkRunPlausibility(run(3000, 5, min * 0.8))).toMatch(/duration/)
    expect(checkRunPlausibility(run(3000, 5, max * 1.2))).toMatch(/duration/)
  })

  it('accepts accelerated and braked runs', () => {
    const { min, max } = durationRange(3000)
    const points = pointsRange(3000)
    const boosted = { ...run(3000, 5, min), score: points.max + 5 * RULES.passBonus }
    const braked = { ...run(3000, 5, max), score: points.min + 5 * RULES.passBonus }
    expect(checkRunPlausibility(boosted)).toBeNull()
    expect(checkRunPlausibility(braked)).toBeNull()
  })

  it('rejects points beyond the multiplier range', () => {
    const points = pointsRange(1000)
    expect(checkRunPlausibility({ ...run(1000, 0), score: points.max + 1 })).toMatch(/score/)
    expect(checkRunPlausibility({ ...run(1000, 0), score: points.min - 1 })).toMatch(/score/)
  })

  it('rejects absurd distances', () => {
    expect(checkRunPlausibility(run(10_000_000, 0))).toMatch(/distance/)
  })
})
