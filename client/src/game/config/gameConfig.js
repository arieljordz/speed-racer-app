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
  // Roadside trees and bushes: one possible item per side every
  // scenerySpacing units of road.
  scenerySpacing: 36,
  treeChance: 0.4,
  bushChance: 0.3,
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

// Difficulty rises linearly with distance until rampDistance, then holds.
// Linear interpolation means there are never sudden jumps.
export const DIFFICULTY = {
  // Meters travelled until maximum difficulty (about 2.5 minutes of play).
  rampDistance: 4000,
  // Road scroll speed in world units per second.
  startSpeed: 140,
  maxSpeed: 320,
  // Time between enemy rows, in seconds of enemy travel. Each gap is
  // randomly stretched by up to gapJitter (0.5 = +50%).
  startGapTime: 1.3,
  minGapTime: 0.65,
  gapJitter: 0.5,
  // Chance that a row has two cars instead of one. Two-car rows only
  // appear after doubleFromDistance meters.
  doubleFromDistance: 150,
  maxDoubleChance: 0.35,
}

const ENEMY_HEIGHT = 32

export const ENEMY = {
  width: 20,
  height: ENEMY_HEIGHT,
  hitboxInsetX: 2,
  hitboxInsetY: 3,
  // Enemy traffic drives forward too, so it scrolls down slower than the
  // road: on-screen speed = road speed x relativeSpeed.
  relativeSpeed: 0.6,
  // Smallest top-to-top distance between rows: room for an enemy, the
  // player and some slack, so the player can always fit between rows.
  minRowGap: ENEMY_HEIGHT + PLAYER.height + 28,
  // Travel before the first row, giving the player a moment to settle.
  firstRowGap: 120,
  // Enough pooled cars for a full screen of tightly packed rows.
  poolSize: 16,
  colors: ['#ff4d4d', '#ffd23f', '#3ddc84', '#ff8c1a', '#b57bff', '#f2f2f2'],
}

export const EFFECTS = {
  // After a crash the game keeps animating for this long before the
  // game-over screen appears.
  crashDuration: 0.9,
  // Screen shake at the moment of impact (skipped with reduced motion).
  shakeAmplitude: 3,
  shakeDuration: 0.35,
  // "+10" popups when a car is passed.
  popupDuration: 0.7,
  popupRise: 18,
  popupPoolSize: 8,
}

export const SCORE = {
  // Conversion used for the distance display and the score formula.
  unitsPerMeter: 8,
  // Score = whole meters travelled + passBonus for each enemy passed.
  passBonus: 10,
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
  crashOuter: '#ff8c1a',
  crashInner: '#ffe14d',
  crashSmoke: '#3a3a3a',
  popup: '#ffe14d',
  popupShadow: '#000000',
}

/** X coordinate of the centre of a lane (0-based). */
export function laneCenterX(lane) {
  return ROAD.left + ROAD.laneWidth * (lane + 0.5)
}
