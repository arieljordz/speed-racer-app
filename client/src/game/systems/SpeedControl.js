import { SPEED_CONTROL } from '../config/gameConfig.js'

/** Pedal states: -1 brake, 0 none, 1 accelerate. */
export const PEDAL = { brake: -1, none: 0, gas: 1 }

/**
 * Accelerate and brake around the cruise speed set by difficulty.
 *
 * `factor` is speed relative to cruise (1 = cruise). Pedals move it at a
 * fixed rate toward full boost or full brake; with no pedal it eases back
 * to 1. Rates are chosen so each change takes the configured time from
 * cruise, so the car never jumps from one speed to another.
 */
export class SpeedControl {
  constructor(config = SPEED_CONTROL) {
    this.config = config
    this.reset()
  }

  reset() {
    this.factor = 1
  }

  /** @param {number} pedal -1, 0 or 1 */
  update(dt, pedal) {
    const c = this.config
    const boostRate = (c.boostFactor - 1) / c.boostTime
    const brakeRate = (1 - c.brakeFactor) / c.brakeTime
    const f = this.factor
    if (pedal > 0) this.factor = Math.min(c.boostFactor, f + boostRate * dt)
    else if (pedal < 0) this.factor = Math.max(c.brakeFactor, f - brakeRate * dt)
    else if (f > 1) this.factor = Math.max(1, f - ((c.boostFactor - 1) / c.releaseTime) * dt)
    else if (f < 1) this.factor = Math.min(1, f + ((1 - c.brakeFactor) / c.releaseTime) * dt)
  }

  /** Actual road speed for a cruise speed. */
  speedFor(cruise) {
    return speedFor(cruise, this.factor, this.config)
  }
}

/** Road speed for a cruise speed and factor, with the boost cap applied. */
export function speedFor(cruise, factor, config = SPEED_CONTROL) {
  if (factor <= 1) return cruise * factor
  return Math.min(cruise * factor, Math.max(cruise, config.maxBoostSpeed))
}

/**
 * Score multiplier for driving at `speed` when cruise is `cruise`: 1 at
 * cruise, rising linearly to maxMultiplier at full boost and falling to
 * minMultiplier at full brake. It uses the actual speed, so a capped boost
 * earns a capped reward.
 */
export function multiplierFor(cruise, speed, config = SPEED_CONTROL) {
  const ratio = speed / cruise
  if (ratio >= 1) {
    const t = Math.min(1, (ratio - 1) / (config.boostFactor - 1))
    return 1 + t * (config.maxMultiplier - 1)
  }
  const t = Math.min(1, (1 - ratio) / (1 - config.brakeFactor))
  return 1 - t * (1 - config.minMultiplier)
}
