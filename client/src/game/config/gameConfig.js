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

// Four lanes of 35 leave 20 units of verge each side for kerbs and trees.
const ROAD_WIDTH = 140
const LANE_COUNT = 4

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
  // Roadside trees, bushes and rocks: one possible item per side every
  // scenerySpacing units of road.
  scenerySpacing: 36,
  treeChance: 0.4,
  bushChance: 0.3,
  rockChance: 0.08,
}

export const PLAYER = {
  // Visible size of the car sprite.
  width: 20,
  height: 32,
  // Distance between the car's bottom edge and the bottom of the world.
  bottomMargin: 24,
  // Second lane from the left (there is no middle lane with four).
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

// Accelerate and brake. The difficulty ramp sets a cruise speed; holding
// a pedal moves a speed factor away from 1 (cruise) and releasing eases it
// back. Speed = cruise x factor, never above maxBoostSpeed when boosting.
// Score per meter scales with speed: maxMultiplier at full boost,
// minMultiplier at full brake, 1 at cruise. The server mirrors these in
// server/src/config/gameRules.js.
export const SPEED_CONTROL = {
  boostFactor: 1.4,
  brakeFactor: 0.5,
  maxBoostSpeed: 400,
  // Seconds from cruise to full boost, cruise to full brake, and to ease
  // back to cruise after letting go.
  boostTime: 1,
  brakeTime: 0.5,
  releaseTime: 0.8,
  maxMultiplier: 2,
  minMultiplier: 0.5,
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
  // After a Classic crash the game keeps animating for this long before
  // the game-over screen appears. A tap or key skips the rest of it, but
  // not at once: the player may still be steering.
  crashDuration: 1.4,
  crashSkipAfter: 0.4,
  // The flat crash burst of the 2D view.
  burstDuration: 0.9,
  // Screen shake at the moment of impact (skipped with reduced motion).
  shakeAmplitude: 3,
  shakeDuration: 0.35,
  // Multiplayer: spark burst where two racers bump, and a lighter shake
  // when it is your car (shake skipped with reduced motion).
  bumpDuration: 0.45,
  bumpShakeAmplitude: 1.5,
  bumpShakeDuration: 0.25,
  // "+10" popups when a car is passed.
  popupDuration: 0.7,
  popupRise: 18,
  popupPoolSize: 8,
  // Wind streaks fade in from streakFromSpeed (0 = start speed, 1 = max).
  streakFromSpeed: 0.3,
  streakCount: 16,
  streakSpacing: 26,
  // Exhaust puffs from the player's car.
  exhaustInterval: 0.09,
  exhaustLife: 0.45,
  exhaustPoolSize: 8,
}

// Purely visual motion. None of it moves hitboxes. Everything except the
// tyre treads is switched off for players who prefer reduced motion.
export const MOTION = {
  // Body bob: amplitude in world units, frequency rising with speed.
  bobAmplitude: 0.35,
  bobBaseHz: 1.6,
  bobSpeedHz: 2.2,
  // Tilt into a lane change, at its strongest mid-slide.
  leanDegrees: 6,
}

// The 3D view (game/render3d). Drawing only: the simulation never reads it.
export const RENDER3D = {
  camera: {
    // Vertical field of view, and how steeply the near edge of the road is
    // seen (degrees below the horizontal; 90 would be straight down).
    fov: 42,
    nearAngle: 68,
    // World units visible either side of the road's centre at the near edge.
    nearHalfWidth: 84,
    // How far the camera draws back at top speed.
    speedPullBack: 24,
  },
  // The camera sees past the point where traffic appears, so distance haze
  // hides everything beyond fullY and clears by startY (world y).
  haze: { color: '#d8f0f7', startY: 48, fullY: -4 },
  // Distances from the kerb of the columns of trees, bushes and rocks.
  sceneryColumns: [7, 30, 56, 84],
  quality: {
    // Share of full resolution; lowered one step at a time when frames
    // average slower than slowFrameMs.
    levels: [1, 0.8, 0.62, 0.5],
    slowFrameMs: 20,
    windowFrames: 60,
    // Longer gaps are pauses, not slow frames.
    maxFrameMs: 250,
    // A step must cut the frame time by at least this share to be kept.
    minGain: 0.08,
  },
  // Crashes and bumps (CollisionEffects). `pools` are the most of each
  // thing ever shown; when they run out the oldest is reused.
  collision: {
    pools: { stars: 4, smoke: 30, sparks: 44, bolts: 20, skids: 8 },
    // What each kind throws out: a Classic crash, your crash in a race, a
    // rival's crash, and two racers bumping. `star` is its size.
    kinds: {
      wreck: { star: 17, smoke: 10, sparks: 16, bolts: 9 },
      crash: { star: 13, smoke: 6, sparks: 10, bolts: 5 },
      rival: { star: 9, smoke: 3, sparks: 6, bolts: 2 },
      bump: { star: 8, smoke: 0, sparks: 12, bolts: 0 },
    },
    // Least time between two flashes, whatever collides (seconds).
    flashGap: 1,
    // Classic only: time runs at `rate` between these moments (seconds),
    // while the camera covers `pushIn` of the way to the crash.
    slowMotion: { from: 0.07, to: 0.32, rate: 0.25 },
    pushIn: 0.15,
    // Seconds between puffs from the wreck.
    wreckPuffEvery: 0.4,
  },
  // Give up on a slow download after this long and play in 2D.
  loadTimeoutMs: 10_000,
}

export const SCORE = {
  // Conversion used for the distance display and the score formula.
  unitsPerMeter: 8,
  // Score = whole meters travelled + passBonus for each enemy passed.
  passBonus: 10,
}

export const COLORS = {
  background: '#0b0d17',
  // Cartoon palette: bright grass, warm-grey asphalt, bold outlines.
  grass: '#4fa84a',
  grassDark: '#45983f',
  flowers: ['#ffffff', '#ffd84a', '#ff8fb3'],
  road: '#585d6a',
  roadSpeckleLight: '#6a707e',
  roadSpeckleDark: '#4a4f5b',
  roadEdgeShadow: 'rgba(0, 0, 0, 0.18)',
  edgeLine: '#f2f2f2',
  laneDash: '#f7f7f7',
  kerbA: '#e23c3c',
  kerbB: '#f7f7f7',
  outline: '#141821',
  crashOuter: '#ff8c1a',
  crashInner: '#ffe14d',
  bumpFlash: '#ffffff',
  crashSmoke: '#d9dce3',
  crashSmokeOutline: '#6b7080',
  crashBolt: '#8d939f',
  exhaust: '#e4e7ee',
  speedStreak: '#ffffff',
  popup: '#ffe14d',
  brakeLight: '#ff2a1a',
  popupShadow: '#141821',
}

/** X coordinate of the centre of a lane (0-based). */
export function laneCenterX(lane) {
  return ROAD.left + ROAD.laneWidth * (lane + 0.5)
}
