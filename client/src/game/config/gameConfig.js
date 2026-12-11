// All tunable game values live here. Units are logical game-world units
// (the world is WORLD.width x WORLD.height) and seconds, unless noted.

export const WORLD = {
  width: 180,
  height: 320,
}

export const LOOP = {
  // Fixed simulation step. Rendering runs once per animation frame.
  fixedStep: 1 / 60,
  // Upper bound on real time processed in one frame, so a long pause
  // (e.g. a backgrounded tab) does not trigger a burst of catch-up steps.
  maxFrameTime: 0.25,
}

const ROAD_WIDTH = 120
const LANE_COUNT = 3

export const ROAD = {
  laneCount: LANE_COUNT,
  width: ROAD_WIDTH,
  left: (WORLD.width - ROAD_WIDTH) / 2,
  laneWidth: ROAD_WIDTH / LANE_COUNT,
  // Lane divider dashes.
  dashLength: 16,
  dashGap: 12,
  dashWidth: 2,
  // Solid edge lines and roadside stripes (kerbs).
  edgeLineWidth: 2,
  kerbWidth: 6,
  kerbSegment: 12,
}

export const PLAYER = {
  // Visible size of the car sprite.
  width: 20,
  height: 32,
  // Distance between the car's bottom edge and the bottom of the world.
  bottomMargin: 24,
  startLane: 1,
  // Time to slide from one lane to the next.
  laneChangeDuration: 0.1,
  // Collision box is slightly smaller than the sprite so near misses feel fair.
  hitboxInsetX: 2,
  hitboxInsetY: 3,
}

export const INPUT = {
  // Holding a direction repeats the lane change after holdDelay, then
  // every repeatInterval, until released.
  holdDelay: 0.25,
  repeatInterval: 0.15,
}

export const SPEED = {
  // Road scroll speed in world units per second. Difficulty ramping
  // arrives in Phase 2; Phase 1 uses the starting speed only.
  start: 120,
}

export const SCORE = {
  // Conversion used for the distance display and the score formula.
  unitsPerMeter: 8,
}

export const COLORS = {
  background: '#0b0d17',
  grass: '#16351f',
  grassDark: '#122c1a',
  road: '#4a4d57',
  edgeLine: '#e8e8e8',
  laneDash: '#f4f4f4',
  kerbA: '#d93a3a',
  kerbB: '#f4f4f4',
  player: '#2ec4ff',
}

/** X coordinate of the centre of a lane (0-based). */
export function laneCenterX(lane) {
  return ROAD.left + ROAD.laneWidth * (lane + 0.5)
}
