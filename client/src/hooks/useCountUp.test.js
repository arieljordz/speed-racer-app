import { describe, expect, it } from 'vitest'
import { countUpValue, easeOutCubic } from './useCountUp.js'

describe('count-up', () => {
  it('eases from 0 to 1', () => {
    expect(easeOutCubic(0)).toBe(0)
    expect(easeOutCubic(1)).toBe(1)
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5)
  })

  it('starts at 0 and ends exactly on the target', () => {
    expect(countUpValue(1234, 0, 900)).toBe(0)
    expect(countUpValue(1234, 900, 900)).toBe(1234)
    expect(countUpValue(1234, 5000, 900)).toBe(1234)
  })

  it('only counts upward, in whole numbers', () => {
    let last = 0
    for (let t = 0; t <= 900; t += 16) {
      const value = countUpValue(777, t, 900)
      expect(Number.isInteger(value)).toBe(true)
      expect(value).toBeGreaterThanOrEqual(last)
      last = value
    }
  })

  it('shows the target at once with no duration', () => {
    expect(countUpValue(50, 0, 0)).toBe(50)
  })
})
