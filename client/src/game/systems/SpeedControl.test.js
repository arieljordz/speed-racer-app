import { describe, expect, it } from 'vitest'
import { SPEED_CONTROL } from '../config/gameConfig.js'
import { SpeedControl, multiplierFor, speedFor } from './SpeedControl.js'

const step = 1 / 60
const hold = (control, pedal, seconds) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) control.update(step, pedal)
}

describe('SpeedControl', () => {
  it('starts at cruise and stays there without a pedal', () => {
    const control = new SpeedControl()
    hold(control, 0, 2)
    expect(control.factor).toBe(1)
  })

  it('takes the configured time to reach full boost and full brake', () => {
    const control = new SpeedControl()
    hold(control, 1, SPEED_CONTROL.boostTime / 2)
    expect(control.factor).toBeCloseTo(1 + (SPEED_CONTROL.boostFactor - 1) / 2, 5)
    hold(control, 1, SPEED_CONTROL.boostTime)
    expect(control.factor).toBe(SPEED_CONTROL.boostFactor)

    const brake = new SpeedControl()
    hold(brake, -1, SPEED_CONTROL.brakeTime + 0.1)
    expect(brake.factor).toBe(SPEED_CONTROL.brakeFactor)
  })

  it('eases back to cruise from either side', () => {
    const control = new SpeedControl()
    hold(control, 1, 2)
    hold(control, 0, SPEED_CONTROL.releaseTime + 0.05)
    expect(control.factor).toBe(1)
    hold(control, -1, 2)
    hold(control, 0, SPEED_CONTROL.releaseTime + 0.05)
    expect(control.factor).toBe(1)
  })

  it('caps the boosted speed', () => {
    expect(speedFor(200, 1.4)).toBe(280)
    expect(speedFor(320, 1.4)).toBe(SPEED_CONTROL.maxBoostSpeed)
    expect(speedFor(320, 0.5)).toBe(160)
  })

  it('maps speed to a multiplier: brake 0.5, cruise 1, boost 2', () => {
    expect(multiplierFor(200, 200)).toBe(1)
    expect(multiplierFor(200, 280)).toBeCloseTo(SPEED_CONTROL.maxMultiplier, 10)
    expect(multiplierFor(200, 100)).toBeCloseTo(SPEED_CONTROL.minMultiplier, 10)
    expect(multiplierFor(200, 240)).toBeCloseTo(1.5, 10)
    // A capped boost earns only what it actually reached.
    expect(multiplierFor(320, 400)).toBeCloseTo(1 + (0.25 / 0.4) * 1, 10)
  })
})
