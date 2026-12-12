import { LIMITS, RULES } from '../config/gameRules.js'

/**
 * Seconds of play needed to travel `meters` at cruise speed (no pedals).
 * Cruise speed depends only on distance travelled, so this is fixed:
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

/** Cruise speed in m/s after `meters` (the difficulty ramp). */
function cruiseAt(meters, rules) {
  const progress = Math.min(1, meters / rules.rampDistance)
  return (rules.startSpeed + (rules.maxSpeed - rules.startSpeed) * progress) / rules.unitsPerMeter
}

/** Seconds to travel `meters` at speed(m) m/s, by midpoint integration. */
function travelTime(meters, speedAt) {
  if (meters <= 0) return 0
  const steps = Math.min(4000, Math.ceil(meters))
  const dm = meters / steps
  let seconds = 0
  for (let i = 0; i < steps; i++) seconds += dm / speedAt((i + 0.5) * dm)
  return seconds
}

/**
 * The quickest and slowest the game allows for `meters`: accelerating the
 * whole way (cruise x boostFactor, capped) or braking the whole way
 * (cruise x brakeFactor). Real runs ramp between pedals, so they fall
 * inside this range.
 */
export function durationRange(meters, rules = RULES) {
  const capped = rules.maxBoostSpeed / rules.unitsPerMeter
  return {
    min: travelTime(meters, (m) => Math.min(cruiseAt(m, rules) * rules.boostFactor, Math.max(cruiseAt(m, rules), capped))),
    max: travelTime(meters, (m) => cruiseAt(m, rules) * rules.brakeFactor),
  }
}

/**
 * Distance points possible for `meters` whole meters: every meter scores
 * between minMultiplier and maxMultiplier (the run may be up to a meter
 * past the whole meters reported).
 */
export function pointsRange(meters, rules = RULES) {
  return {
    min: Math.floor(meters * rules.minMultiplier),
    max: Math.ceil((meters + 1) * rules.maxMultiplier),
  }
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
  if (carsPassed > maxCarsPassed(distance, rules)) return 'too many cars passed for the distance'
  // score = distance points (meters x speed multiplier) + pass bonus.
  const points = score - carsPassed * rules.passBonus
  const possible = pointsRange(distance, rules)
  if (points < possible.min || points > possible.max) return 'score does not match distance and cars passed'

  const range = durationRange(distance, rules)
  const tooFast = range.min * (1 - limits.durationTolerance) - limits.durationSlack
  const tooSlow = range.max * (1 + limits.durationTolerance) + limits.durationSlack
  if (duration < tooFast || duration > tooSlow) return 'duration does not match distance'

  return null
}
