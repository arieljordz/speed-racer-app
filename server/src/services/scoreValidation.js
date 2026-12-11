import { LIMITS, RULES } from '../config/gameRules.js'

/**
 * Seconds of play needed to travel `meters`. The game's speed depends only
 * on distance travelled, so this is fixed:
 *   speed(d) = a + b·d until rampDistance, then the maximum speed.
 * Time is the integral of 1 / speed over distance.
 */
export function expectedDuration(meters, rules = RULES) {
  const a = rules.startSpeed / rules.unitsPerMeter // m/s at the start
  const vMax = rules.maxSpeed / rules.unitsPerMeter
  const ramp = rules.rampDistance
  const b = (vMax - a) / ramp
  const rampMeters = Math.min(meters, ramp)
  let seconds = Math.log((a + b * rampMeters) / a) / b
  if (meters > ramp) seconds += (meters - ramp) / vMax
  return seconds
}

/** Upper bound on cars that can have been passed after `meters`. */
export function maxCarsPassed(meters, rules = RULES) {
  const enemyTravel = meters * rules.unitsPerMeter * rules.relativeSpeed
  if (enemyTravel < rules.firstRowGap) return 0
  const rows = Math.floor((enemyTravel - rules.firstRowGap) / rules.minRowGap) + 1
  return rows * (rules.laneCount - 1)
}

/**
 * Checks that a submitted run could have happened in the real game. The
 * client cannot be fully trusted, but these checks reject edited numbers
 * that break the game's own rules.
 *
 * @param {{ score: number, distance: number, carsPassed: number, duration: number }} run
 * @returns {string | null} a reason if the run is implausible, else null
 */
export function checkRunPlausibility(run, rules = RULES, limits = LIMITS) {
  const { score, distance, carsPassed, duration } = run

  if (distance > limits.maxDistance) return 'distance is too large'
  if (duration > limits.maxDuration) return 'duration is too long'
  if (score !== distance + carsPassed * rules.passBonus) return 'score does not match distance and cars passed'
  if (carsPassed > maxCarsPassed(distance, rules)) return 'too many cars passed for the distance'

  const expected = expectedDuration(distance, rules)
  const tolerance = expected * limits.durationTolerance + limits.durationSlack
  if (Math.abs(duration - expected) > tolerance) return 'duration does not match distance'

  return null
}
