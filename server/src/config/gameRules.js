// Game constants the server needs to check submitted scores. They mirror
// client/src/game/config/gameConfig.js; test/gameRules.test.js fails if the
// two drift apart.

export const GAME_MODES = ['classic']

// Selectable racer IDs (client/src/game/config/racers.js). Racers only
// change looks, so they play no part in score checks; the list is used to
// validate Player.selectedCar.
export const RACER_IDS = ['classic', 'workhorse', 'coupe', 'veteran']

export const RULES = {
  unitsPerMeter: 8,
  passBonus: 10,
  // Road speed in world units per second, rising linearly with distance.
  startSpeed: 140,
  maxSpeed: 320,
  rampDistance: 4000, // meters
  // Enemy traffic.
  laneCount: 4,
  relativeSpeed: 0.6,
  minRowGap: 92, // world units, top to top
  firstRowGap: 120, // world units
  // Accelerate and brake (SPEED_CONTROL in gameConfig.js): speed is cruise
  // x factor between brakeFactor and boostFactor (boost capped at
  // maxBoostSpeed); points per meter between minMultiplier and maxMultiplier.
  boostFactor: 1.4,
  brakeFactor: 0.5,
  maxBoostSpeed: 400,
  maxMultiplier: 2,
  minMultiplier: 0.5,
}

// Generous sanity limits; anything above is rejected outright.
export const LIMITS = {
  maxDistance: 200_000, // meters
  maxDuration: 4 * 60 * 60, // seconds
  // Allowed difference between reported and expected run time.
  durationTolerance: 0.1, // 10%
  durationSlack: 1.5, // seconds
}
