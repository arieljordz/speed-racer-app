import { SCORE } from '../config/gameConfig.js'

/**
 * Score formula (documented in CLAUDE.md §4):
 *   score = floor(sum of meters travelled x speed multiplier)
 *         + passBonus x enemy cars passed
 *
 * The multiplier is 1 at cruise speed (so a run without the pedals scores
 * 1 point per meter), higher while accelerating, lower while braking.
 */
export class ScoreManager {
  constructor(config = SCORE) {
    this.config = config
    this.reset()
  }

  reset() {
    this.carsPassed = 0
    this.points = 0
  }

  addPassedCar() {
    this.carsPassed++
  }

  /** Adds distance travelled this step (world units) at a score multiplier. */
  addDistance(units, multiplier = 1) {
    this.points += (units / this.config.unitsPerMeter) * multiplier
  }

  metersFromUnits(units) {
    return Math.floor(units / this.config.unitsPerMeter)
  }

  get total() {
    // The epsilon keeps float sums like 99.99999 from losing a point.
    return Math.floor(this.points + 1e-9) + this.carsPassed * this.config.passBonus
  }
}
