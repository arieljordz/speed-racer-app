// Multiplayer race simulation.
//
// This file is shared byte for byte by the client
// (client/src/game/multiplayer/raceSim.js, which predicts the local car so
// controls respond instantly) and the server (server/src/race/raceSim.js,
// which decides the official result). server/test/raceSim.test.js fails if
// the two copies differ, and client tests check RACE_RULES against
// gameConfig.js. Edit one, then copy it over the other.
//
// It is fully deterministic: the same seed and the same inputs (lane
// changes and pedal changes) at the same ticks give the same race on any
// machine. So: no Math.random, no
// clocks, no trigonometry; traffic comes from a seeded PRNG.
//
// It plays like Classic mode (three lanes, a ~100 ms lane slide, the same
// difficulty ramp, accelerate/brake and fair traffic rules) with two
// differences for racing:
// - The race ends at a finish line (raceDistance meters).
// - A crash does not end the race: the car stalls briefly, then recovers,
//   with a short period where it cannot crash again.
// - Racers start side by side, one per lane, and can bump each other. A
//   bump never stalls: both cars lose speed and get the same protection
//   window as after a crash. The server decides bumps (it alone sees every
//   car) and adds them to each car's timeline as events, like inputs.
//
// Traffic depends only on distance (gaps use the course speed for the
// distance reached, not the car's actual speed), so every racer with the
// same seed meets exactly the same traffic.

export const RACE_RULES = Object.freeze({
  // Fixed simulation step (seconds).
  step: 1 / 60,
  worldHeight: 320,
  // Road: matches ROAD in gameConfig.js.
  roadLeft: 20,
  laneWidth: 35,
  laneCount: 4,
  // Player car: matches PLAYER.
  playerWidth: 20,
  playerHeight: 32,
  playerBottomMargin: 24,
  startLane: 1,
  laneChangeDuration: 0.1,
  playerInsetX: 2,
  playerInsetY: 3,
  // Traffic: matches ENEMY.
  enemyWidth: 20,
  enemyHeight: 32,
  enemyInsetX: 2,
  enemyInsetY: 3,
  relativeSpeed: 0.6,
  minRowGap: 92,
  firstRowGap: 120,
  enemyColorCount: 6,
  enemyModelCount: 3,
  // Difficulty: matches DIFFICULTY.
  startSpeed: 140,
  maxSpeed: 320,
  rampDistance: 4000,
  startGapTime: 1.3,
  minGapTime: 0.65,
  gapJitter: 0.5,
  doubleFromDistance: 150,
  maxDoubleChance: 0.35,
  // Matches SCORE.unitsPerMeter.
  unitsPerMeter: 8,
  // Race only.
  raceDistance: 1500, // meters to the finish line (about 70 s clean)
  stunTime: 0.6, // seconds stalled after a crash
  stunSpeed: 40, // road speed while stalled
  recoverAccel: 110, // units/s^2 back up to speed after a stall
  // Accelerate and brake: matches SPEED_CONTROL in gameConfig.js. Pedals do
  // nothing while stalled.
  boostFactor: 1.4,
  brakeFactor: 0.5,
  maxBoostSpeed: 400,
  boostTime: 1,
  brakeTime: 0.5,
  releaseTime: 0.8,
  ghostTime: 2, // seconds after a crash or bump in which the car cannot collide again
  // Racer-to-racer bumps: each car keeps this share of its speed, then
  // speeds back up like after a stall. A car that changed lane into a
  // rival bounces back to the lane it came from.
  bumpSpeedFactor: 0.7,
  // How far back the server will replay a late input (ticks). Larger is
  // kinder to slow connections; smaller leaves less room to react late.
  maxRewindTicks: 18,
  // Past states each timeline keeps (ticks). More than maxRewindTicks, so
  // the server can check bumps on ticks no late input can change any more,
  // even if its timer runs late.
  historyTicks: 90,
})

const R = RACE_RULES

export const FINISH_UNITS = R.raceDistance * R.unitsPerMeter
export const PLAYER_Y = R.worldHeight - R.playerBottomMargin - R.playerHeight

/** X coordinate of the centre of a lane (0-based). */
export function laneX(lane) {
  return R.roadLeft + R.laneWidth * (lane + 0.5)
}

/** Road speed and traffic settings for a distance (meters). Like DifficultyManager. */
const course = { speed: 0, gapTime: 0, doubleChance: 0 }
export function courseAt(meters) {
  const progress = clamp01(meters / R.rampDistance)
  course.speed = R.startSpeed + (R.maxSpeed - R.startSpeed) * progress
  course.gapTime = R.startGapTime + (R.minGapTime - R.startGapTime) * progress
  course.doubleChance =
    R.maxDoubleChance * clamp01((meters - R.doubleFromDistance) / (R.rampDistance - R.doubleFromDistance))
  return course
}

function clamp01(t) {
  return t < 0 ? 0 : t > 1 ? 1 : t
}

// Smooth start and stop for the lane slide (same as PlayerCar).
function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)
}

/**
 * Starting lane for the racer at `index` in room order: one per lane, left
 * to right. Rooms hold at most laneCount racers (the server caps them), so
 * the wrap-around is only a safeguard.
 */
export function startLaneFor(index) {
  return ((index % R.laneCount) + R.laneCount) % R.laneCount
}

/** A racer at the start line. Plain data, so it can be cloned and sent as JSON. */
export function createRacerState(seed, lane = R.startLane) {
  const x = laneX(lane)
  return {
    tick: 0,
    lane,
    x,
    slideFromX: x,
    slideTime: 0,
    sliding: false,
    distance: 0, // world units
    speed: R.startSpeed,
    pedal: 0, // -1 brake, 0 none, 1 accelerate (from inputs)
    factor: 1, // speed relative to course speed, moved by the pedal
    recovering: false, // speeding back up after a stall
    stun: 0,
    ghost: 0,
    crashes: 0,
    bumps: 0,
    carsPassed: 0,
    finished: false,
    finishTime: -1, // seconds, to a fraction of a tick
    rng: seed >>> 0,
    travel: 0,
    nextGap: R.firstRowGap,
    prevBlocked: Array.from({ length: R.laneCount }, () => false),
    lastColor: -1,
    nextEnemyId: 1,
    // { id, lane, y, color, model, passed }; color/model are indexes.
    enemies: [],
  }
}

export function cloneRacerState(s) {
  const copy = { ...s, prevBlocked: s.prevBlocked.slice(), enemies: [] }
  for (let i = 0; i < s.enemies.length; i++) copy.enemies.push({ ...s.enemies[i] })
  return copy
}

/** mulberry32: small, fast, and identical everywhere. Returns 0 <= n < 1. */
function nextRandom(s) {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

function pick(list, s) {
  return list[Math.min(list.length - 1, Math.floor(nextRandom(s) * list.length))]
}

/** Request a move of one lane (-1 left, +1 right). Returns true if the car moves. */
export function moveRacer(s, dir) {
  if (s.finished || (dir !== -1 && dir !== 1)) return false
  const target = Math.min(R.laneCount - 1, Math.max(0, s.lane + dir))
  if (target === s.lane) return false
  s.lane = target
  s.slideFromX = s.x
  s.slideTime = 0
  s.sliding = true
  return true
}

/** Sets the pedal (-1 brake, 0 none, 1 accelerate). Returns true if it changed. */
export function setPedal(s, pedal) {
  if (s.finished || (pedal !== -1 && pedal !== 0 && pedal !== 1) || pedal === s.pedal) return false
  s.pedal = pedal
  return true
}

/** Moves the speed factor toward the pedal's target, as SpeedControl does in Classic. */
function updateFactor(s, dt) {
  const f = s.factor
  if (s.pedal > 0) s.factor = Math.min(R.boostFactor, f + ((R.boostFactor - 1) / R.boostTime) * dt)
  else if (s.pedal < 0) s.factor = Math.max(R.brakeFactor, f - ((1 - R.brakeFactor) / R.brakeTime) * dt)
  else if (f > 1) s.factor = Math.max(1, f - ((R.boostFactor - 1) / R.releaseTime) * dt)
  else if (f < 1) s.factor = Math.min(1, f + ((1 - R.brakeFactor) / R.releaseTime) * dt)
}

/** Road speed for a course speed and factor; a boost never passes maxBoostSpeed. */
function pedalSpeed(courseSpeed, factor) {
  if (factor <= 1) return courseSpeed * factor
  return Math.min(courseSpeed * factor, Math.max(courseSpeed, R.maxBoostSpeed))
}

const ALL_LANES = Array.from({ length: R.laneCount }, (_, i) => i)
const rowBlocked = Array.from({ length: R.laneCount }, () => false)

/** Same fairness rules as SpawnManager: one lane is always passable. */
function chooseRow(s, doubleChance) {
  const prevFree = ALL_LANES.filter((lane) => !s.prevBlocked[lane])
  rowBlocked.fill(false)
  if (nextRandom(s) < doubleChance) {
    const freeLane = pick(prevFree, s)
    for (const lane of ALL_LANES) rowBlocked[lane] = lane !== freeLane
    return
  }
  const candidates = prevFree.length === 1 ? ALL_LANES.filter((lane) => lane !== prevFree[0]) : ALL_LANES
  rowBlocked[pick(candidates, s)] = true
}

function spawnRow(s, y, doubleChance) {
  chooseRow(s, doubleChance)
  for (let lane = 0; lane < R.laneCount; lane++) {
    if (!rowBlocked[lane]) continue
    let color = Math.floor(nextRandom(s) * R.enemyColorCount)
    if (color === s.lastColor) color = (color + 1) % R.enemyColorCount
    s.lastColor = color
    const model = Math.floor(nextRandom(s) * R.enemyModelCount)
    s.enemies.push({ id: s.nextEnemyId++, lane, y, color, model, passed: false })
  }
  for (let lane = 0; lane < R.laneCount; lane++) s.prevBlocked[lane] = rowBlocked[lane]
}

function overlaps(s, e) {
  const ax = s.x - R.playerWidth / 2 + R.playerInsetX
  const aw = R.playerWidth - R.playerInsetX * 2
  const ay = PLAYER_Y + R.playerInsetY
  const ah = R.playerHeight - R.playerInsetY * 2
  const bx = laneX(e.lane) - R.enemyWidth / 2 + R.enemyInsetX
  const bw = R.enemyWidth - R.enemyInsetX * 2
  const by = e.y + R.enemyInsetY
  const bh = R.enemyHeight - R.enemyInsetY * 2
  return ax < bx + bw && bx < ax + aw && ay < by + bh && by < ay + ah
}

/** Advances a racer by one fixed step. Apply this tick's moves first. */
export function stepRacer(s) {
  const dt = R.step
  s.tick++
  if (s.finished) return

  if (s.sliding) {
    s.slideTime += dt
    const t = Math.min(1, s.slideTime / R.laneChangeDuration)
    const targetX = laneX(s.lane)
    s.x = s.slideFromX + (targetX - s.slideFromX) * easeInOut(t)
    if (t >= 1) {
      s.x = targetX
      s.sliding = false
    }
  }

  const c = courseAt(s.distance / R.unitsPerMeter)
  if (s.stun > 0) {
    s.stun = Math.max(0, s.stun - dt)
    s.speed = R.stunSpeed
    s.factor = 1
    s.recovering = true
  } else {
    updateFactor(s, dt)
    const target = pedalSpeed(c.speed, s.factor)
    if (s.recovering && s.speed < target) {
      s.speed = Math.min(target, s.speed + R.recoverAccel * dt)
    } else {
      s.recovering = false
      s.speed = target
    }
  }
  if (s.ghost > 0) s.ghost = Math.max(0, s.ghost - dt)

  const before = s.distance
  s.distance += s.speed * dt

  // Traffic scrolls at relativeSpeed x road speed, as in Classic mode.
  const enemyMove = s.speed * R.relativeSpeed * dt
  s.travel += enemyMove
  if (s.travel >= s.nextGap) {
    s.travel -= s.nextGap
    spawnRow(s, -R.enemyHeight + s.travel, c.doubleChance)
    const time = c.gapTime * (1 + nextRandom(s) * R.gapJitter)
    s.nextGap = Math.max(R.minRowGap, time * c.speed * R.relativeSpeed)
  }

  const playerBottom = PLAYER_Y + R.playerHeight
  for (let i = s.enemies.length - 1; i >= 0; i--) {
    const e = s.enemies[i]
    e.y += enemyMove
    if (s.ghost === 0 && overlaps(s, e)) {
      s.enemies.splice(i, 1)
      s.crashes++
      s.stun = R.stunTime
      s.ghost = R.ghostTime
      s.speed = R.stunSpeed
      continue
    }
    if (!e.passed && e.y > playerBottom) {
      e.passed = true
      s.carsPassed++
    }
    if (e.y > R.worldHeight) s.enemies.splice(i, 1)
  }

  if (s.distance >= FINISH_UNITS) {
    s.finished = true
    // Crossing time to a fraction of a step, so near ties are fair.
    const fraction = (FINISH_UNITS - before) / (s.distance - before)
    s.finishTime = (s.tick - 1 + fraction) * dt
  }
}

// ------------------------------------------------------------ racer bumps

/** Nearest lane to an x position. */
function laneOfX(x) {
  const lane = Math.round((x - R.roadLeft) / R.laneWidth - 0.5)
  return lane < 0 ? 0 : lane > R.laneCount - 1 ? R.laneCount - 1 : lane
}

/**
 * True when two racers (states at the same tick) touch. Uses the player
 * hitbox for both, placed as everyone sees them: rivals are drawn offset
 * by their distance gap x relativeSpeed, like traffic. Finished cars never
 * touch; protection is not checked here (see racersOverlap).
 */
export function racersTouch(a, b) {
  if (a.finished || b.finished) return false
  const width = R.playerWidth - R.playerInsetX * 2
  const height = R.playerHeight - R.playerInsetY * 2
  const dx = a.x - b.x
  const dy = (a.distance - b.distance) * R.relativeSpeed
  return dx < width && -dx < width && dy < height && -dy < height
}

/** True when two racers touch and neither is inside its protection window. */
export function racersOverlap(a, b) {
  return a.ghost === 0 && b.ghost === 0 && racersTouch(a, b)
}

/** Key of the pair of indexes i < j in a list of `count` racers. */
const pairKey = (i, j, count) => i * count + j

/**
 * Pairs of racers touching at this tick (protected or not), as a Set of
 * pair keys, to pass to findBumps for the next tick.
 */
export function touchingPairs(states) {
  const pairs = new Set()
  for (let i = 0; i < states.length; i++) {
    for (let j = i + 1; j < states.length; j++) {
      if (states[i] && states[j] && racersTouch(states[i], states[j])) pairs.add(pairKey(i, j, states.length))
    }
  }
  return pairs
}

/**
 * Lane `a` bounces back to, or -1. A car is at fault when it is sliding
 * toward the other car; it returns to the lane it came from. "Toward" is
 * measured from where the slide started, so two cars swapping lanes that
 * meet at the same x both bounce.
 */
function bounceLane(a, b) {
  if (!a.sliding) return -1
  const from = laneOfX(a.slideFromX)
  if (from === a.lane) return -1
  return (a.lane - from) * (b.x - a.slideFromX) > 0 ? from : -1
}

/**
 * Bumps between racers whose states are all at the same tick. `states` is
 * in a fixed order (room order), so every machine resolves the same pairs
 * the same way; a car bumped once this tick is protected for the rest.
 * Only a new contact bumps: a pair in `touching` (touchingPairs of the
 * previous tick) is skipped, so cars that passed through each other while
 * protected, or were just bumped, do not bump again until they separate.
 * Returns [{ a, b, laneA, laneB }] with indexes into `states`.
 */
export function findBumps(states, touching = null) {
  const bumps = []
  const bumped = new Set()
  for (let i = 0; i < states.length; i++) {
    for (let j = i + 1; j < states.length; j++) {
      if (bumped.has(i) || bumped.has(j)) continue
      const a = states[i]
      const b = states[j]
      if (!a || !b || touching?.has(pairKey(i, j, states.length)) || !racersOverlap(a, b)) continue
      bumps.push({ a: i, b: j, laneA: bounceLane(a, b), laneB: bounceLane(b, a) })
      bumped.add(i)
      bumped.add(j)
    }
  }
  return bumps
}

/** Applies a bump to one car: speed loss, protection, and maybe a bounce back. */
export function applyBump(s, lane = -1) {
  if (s.finished) return
  s.speed *= R.bumpSpeedFactor
  s.recovering = true
  s.ghost = R.ghostTime
  s.bumps++
  if (lane >= 0 && lane !== s.lane) {
    s.lane = lane
    s.slideFromX = s.x
    s.slideTime = 0
    s.sliding = true
  }
}

/**
 * A racer plus its recent history, so an input that arrives late can be
 * applied at the tick it was made: rewind to that tick and replay. Used by
 * the server for fairness and by the client to re-sync with the server.
 */
export class RacerTimeline {
  constructor(seed, { maxRewindTicks = R.maxRewindTicks, historyTicks = R.historyTicks, lane = R.startLane } = {}) {
    this.maxRewindTicks = maxRewindTicks
    this.historyTicks = Math.max(maxRewindTicks, historyTicks)
    this.state = createRacerState(seed, lane)
    // First tick this timeline has history for (it may start mid-race).
    this.baseTick = 0
    // Events sorted by tick: lane changes { tick, dir, seq }, pedal changes
    // { tick, pedal, seq } and bumps { tick, bump: true, lane }. Same-tick
    // events keep arrival order.
    this.inputs = []
    // tick -> state at the start of that tick (before its inputs).
    this.history = new Map()
  }

  /** The oldest tick an input can still be applied at. */
  get earliestTick() {
    return Math.max(this.baseTick, this.state.tick - this.maxRewindTicks)
  }

  /** The oldest tick with a stored state. */
  get oldestHistoryTick() {
    return Math.max(this.baseTick, this.state.tick - this.historyTicks)
  }

  /**
   * Adds a bump at `tick` (decided by the server from settled states). Not
   * limited by the input rewind window, only by the stored history.
   * Returns the tick used, or -1 if that tick is no longer stored.
   */
  addBump(tick, lane = -1) {
    if (tick < this.oldestHistoryTick) return -1
    const event = { tick, bump: true, lane }
    let i = this.inputs.length
    while (i > 0 && this.inputs[i - 1].tick > tick) i--
    this.inputs.splice(i, 0, event)
    if (tick < this.state.tick) {
      const target = this.state.tick
      this.state = cloneRacerState(this.history.get(tick))
      this.advanceTo(target)
    }
    return tick
  }

  /**
   * Adds a lane input made at `tick`. Ticks older than the rewind window
   * are moved up to the oldest allowed tick. Returns the tick used.
   */
  addInput(tick, dir, seq = 0) {
    return this.insert(tick, { dir, seq })
  }

  /** Adds a pedal change (-1, 0, 1) made at `tick`, like addInput. */
  addPedal(tick, pedal, seq = 0) {
    return this.insert(tick, { pedal, seq })
  }

  insert(tick, input) {
    const at = Math.max(tick, this.earliestTick)
    input.tick = at
    let i = this.inputs.length
    while (i > 0 && this.inputs[i - 1].tick > at) i--
    this.inputs.splice(i, 0, input)
    if (at < this.state.tick) {
      const target = this.state.tick
      this.state = cloneRacerState(this.history.get(at))
      this.advanceTo(target)
    }
    return at
  }

  /** Simulates forward until state.tick === target. */
  advanceTo(target) {
    const inputs = this.inputs
    while (this.state.tick < target) {
      const s = this.state
      this.history.set(s.tick, cloneRacerState(s))
      for (let i = 0; i < inputs.length; i++) {
        const input = inputs[i]
        if (input.tick > s.tick) break
        if (input.tick !== s.tick) continue
        if (input.bump) applyBump(s, input.lane)
        else if (input.pedal !== undefined) setPedal(s, input.pedal)
        else moveRacer(s, input.dir)
      }
      stepRacer(s)
    }
    this.prune()
  }

  /** Replaces the current state (e.g. with the server's) and replays inputs since then. */
  resetTo(state, target = state.tick) {
    this.state = cloneRacerState(state)
    this.baseTick = state.tick
    this.history.clear()
    this.advanceTo(Math.max(target, state.tick))
  }

  stateAt(tick) {
    if (tick === this.state.tick) return this.state
    return this.history.get(tick) ?? null
  }

  prune() {
    // Keep states (and the events needed to replay from them) for
    // historyTicks; inputs are still clamped to the shorter rewind window.
    const oldest = this.oldestHistoryTick
    for (const tick of this.history.keys()) {
      if (tick < oldest) this.history.delete(tick)
      else break
    }
    let drop = 0
    while (drop < this.inputs.length && this.inputs[drop].tick < oldest) drop++
    if (drop > 0) this.inputs.splice(0, drop)
  }
}

/** True when two states of the same racer agree on everything that matters. */
export function statesMatch(a, b) {
  return (
    a.tick === b.tick &&
    a.lane === b.lane &&
    a.pedal === b.pedal &&
    a.crashes === b.crashes &&
    a.bumps === b.bumps &&
    a.finished === b.finished &&
    a.enemies.length === b.enemies.length &&
    Math.abs(a.distance - b.distance) < 0.001 &&
    Math.abs(a.x - b.x) < 0.001
  )
}
