import { DIFFICULTY } from '../config/gameConfig.js'

function lerp(a, b, t) {
  return a + (b - a) * t
}

function clamp01(t) {
  return Math.min(1, Math.max(0, t))
}

/**
 * Maps distance travelled to the current difficulty. Every value changes
 * linearly with distance and is capped once rampDistance is reached.
 */
export class DifficultyManager {
  constructor(config = DIFFICULTY) {
    this.config = config
    this.update(0)
  }

  /** @param {number} distanceMeters distance travelled this run */
  update(distanceMeters) {
    const c = this.config
    const progress = clamp01(distanceMeters / c.rampDistance)
    this.progress = progress
    this.speed = lerp(c.startSpeed, c.maxSpeed, progress)
    this.gapTime = lerp(c.startGapTime, c.minGapTime, progress)
    this.doubleChance =
      c.maxDoubleChance *
      clamp01((distanceMeters - c.doubleFromDistance) / (c.rampDistance - c.doubleFromDistance))
  }
}
