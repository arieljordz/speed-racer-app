import { SCORE } from '../config/gameConfig.js'

/**
 * Score formula (documented in CLAUDE.md §4):
 *   score = whole meters travelled + passBonus x enemy cars passed
 */
export class ScoreManager {
  constructor(config = SCORE) {
    this.config = config
    this.reset()
  }

  reset() {
    this.carsPassed = 0
  }

  addPassedCar() {
    this.carsPassed++
  }

  metersFromUnits(units) {
    return Math.floor(units / this.config.unitsPerMeter)
  }

  scoreFor(distanceUnits) {
    return this.metersFromUnits(distanceUnits) + this.carsPassed * this.config.passBonus
  }
}
