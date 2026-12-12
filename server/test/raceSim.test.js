import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import {
  FINISH_UNITS,
  PLAYER_Y,
  RACE_RULES,
  RacerTimeline,
  applyBump,
  cloneRacerState,
  courseAt,
  createRacerState,
  findBumps,
  laneX,
  moveRacer,
  racersOverlap,
  setPedal,
  startLaneFor,
  statesMatch,
  stepRacer,
  touchingPairs,
} from '../src/race/raceSim.js'

const R = RACE_RULES

const run = (seed, ticks, inputs = new Map()) => {
  const s = createRacerState(seed)
  for (let t = 0; t < ticks; t++) {
    if (inputs.has(t)) moveRacer(s, inputs.get(t))
    stepRacer(s)
  }
  return s
}

describe('shared race simulation', () => {
  it('is the same file on client and server', async () => {
    const server = await readFile(new URL('../src/race/raceSim.js', import.meta.url), 'utf8')
    const client = await readFile(new URL('../../client/src/game/multiplayer/raceSim.js', import.meta.url), 'utf8')
    expect(client).toBe(server)
  })

  it('is deterministic for a seed and inputs', () => {
    const inputs = new Map([
      [30, -1],
      [200, 1],
      [201, 1],
      [900, -1],
    ])
    expect(run(42, 3000, inputs)).toEqual(run(42, 3000, inputs))
    expect(run(42, 3000).enemies).not.toEqual(run(43, 3000).enemies)
  })

  it('gives every racer the same traffic, whatever their speed', () => {
    // One racer crashes a lot (stays in lane), the other dodges nothing but
    // is ghosted; the traffic pattern by distance must still match.
    const rowsOf = (s, log) => {
      const before = s.nextEnemyId
      stepRacer(s)
      for (const e of s.enemies) if (e.id >= before) log.push(`${e.id}:${e.lane}:${e.color}`)
    }
    const a = createRacerState(7)
    const b = createRacerState(7)
    b.stun = 1 // b starts slower
    const rowsA = []
    const rowsB = []
    while (a.nextEnemyId < 40) rowsOf(a, rowsA)
    while (b.nextEnemyId < 40) rowsOf(b, rowsB)
    expect(rowsB.slice(0, 30)).toEqual(rowsA.slice(0, 30))
  })

  it('always leaves a lane free in every row', () => {
    const s = createRacerState(99)
    s.ghost = 1e9 // never crash, so the whole course is generated
    const rows = new Map()
    while (s.distance < FINISH_UNITS) {
      const before = s.nextEnemyId
      stepRacer(s)
      for (const e of s.enemies) if (e.id >= before) rows.set(e.y, (rows.get(e.y) ?? 0) + 1)
    }
    expect(Math.max(...rows.values())).toBeLessThan(RACE_RULES.laneCount)
  })

  it('slides lanes, stops at the edges and stalls on a crash', () => {
    const s = createRacerState(1)
    expect(moveRacer(s, -1)).toBe(true)
    expect(moveRacer(s, -1)).toBe(false)
    for (let i = 0; i < 6; i++) stepRacer(s)
    expect(s.x).toBe(laneX(0))

    s.enemies.push({ id: 999, lane: 0, y: PLAYER_Y - 10, color: 0, model: 0, passed: false })
    stepRacer(s)
    expect(s.crashes).toBe(1)
    expect(s.speed).toBe(RACE_RULES.stunSpeed)
    expect(s.ghost).toBeGreaterThan(0)
  })

  it('accelerates, brakes and eases back to course speed', () => {
    const ghost = (s) => {
      s.ghost = 1e9
      return s
    }
    const cruise = ghost(createRacerState(3))
    const boost = ghost(createRacerState(3))
    const brake = ghost(createRacerState(3))
    expect(setPedal(boost, 1)).toBe(true)
    expect(setPedal(boost, 1)).toBe(false)
    setPedal(brake, -1)
    for (let i = 0; i < 90; i++) [cruise, boost, brake].forEach(stepRacer)
    expect(boost.factor).toBe(RACE_RULES.boostFactor)
    // Speed is set from the course speed at the start of the step.
    const course = (s) => courseAt((s.distance - s.speed * RACE_RULES.step) / RACE_RULES.unitsPerMeter).speed
    expect(cruise.speed).toBeCloseTo(course(cruise), 5)
    expect(boost.speed).toBeCloseTo(course(boost) * RACE_RULES.boostFactor, 5)
    expect(brake.speed).toBeCloseTo(course(brake) * RACE_RULES.brakeFactor, 5)
    expect(boost.distance).toBeGreaterThan(cruise.distance)
    expect(brake.distance).toBeLessThan(cruise.distance)

    setPedal(boost, 0)
    for (let i = 0; i < 60; i++) stepRacer(boost)
    expect(boost.factor).toBe(1)
  })

  it('ignores the pedal while stalled, then recovers smoothly', () => {
    const s = createRacerState(1)
    setPedal(s, 1)
    for (let i = 0; i < 60; i++) stepRacer(s)
    s.enemies.push({ id: 999, lane: s.lane, y: PLAYER_Y - 10, color: 0, model: 0, passed: false })
    stepRacer(s)
    expect(s.crashes).toBe(1)
    while (s.stun > 0) {
      stepRacer(s)
      expect(s.factor).toBe(1)
      expect(s.speed).toBe(RACE_RULES.stunSpeed)
    }
    let previous = s.speed
    for (let i = 0; i < 120; i++) {
      stepRacer(s)
      expect(s.speed).toBeGreaterThanOrEqual(previous)
      expect(s.speed - previous).toBeLessThanOrEqual(RACE_RULES.recoverAccel * RACE_RULES.step + 1e-9)
      previous = s.speed
    }
  })

  it('finishes sooner when boosting the whole way', () => {
    const finish = (pedal) => {
      const s = createRacerState(9)
      s.ghost = 1e9
      setPedal(s, pedal)
      while (!s.finished) stepRacer(s)
      return s.finishTime
    }
    expect(finish(1)).toBeLessThan(finish(0))
    expect(finish(-1)).toBeGreaterThan(finish(0))
  })

  it('finishes at the finish line with a sub-tick time', () => {
    const s = createRacerState(5)
    s.ghost = 1e9
    while (!s.finished) stepRacer(s)
    expect(s.distance).toBeGreaterThanOrEqual(FINISH_UNITS)
    expect(s.finishTime).toBeGreaterThan((s.tick - 1) * RACE_RULES.step)
    expect(s.finishTime).toBeLessThanOrEqual(s.tick * RACE_RULES.step)
    const tick = s.tick
    stepRacer(s)
    expect(moveRacer(s, 1)).toBe(false)
    expect(s.tick).toBe(tick + 1)
  })
})

describe('RacerTimeline', () => {
  it('a late input gives the same result as one on time', () => {
    const onTime = new RacerTimeline(11)
    onTime.addInput(100, -1, 1)
    onTime.advanceTo(400)

    const late = new RacerTimeline(11)
    late.advanceTo(110)
    expect(late.addInput(100, -1, 1)).toBe(100)
    late.advanceTo(400)
    expect(statesMatch(late.state, onTime.state)).toBe(true)
    expect(late.state).toEqual(onTime.state)
  })

  it('a late pedal change gives the same result as one on time', () => {
    const onTime = new RacerTimeline(42)
    onTime.addPedal(10, 1, 1)
    onTime.addInput(40, -1, 2)
    onTime.addPedal(50, -1, 3)
    onTime.advanceTo(100)

    const late = new RacerTimeline(42)
    late.advanceTo(15)
    late.addPedal(10, 1, 1)
    late.advanceTo(55)
    late.addInput(40, -1, 2)
    late.addPedal(50, -1, 3)
    late.advanceTo(100)
    expect(statesMatch(late.state, onTime.state)).toBe(true)
    expect(late.state.distance).toBe(onTime.state.distance)
    expect(late.state.pedal).toBe(-1)
  })

  it('never rewinds past the rewind window', () => {
    const t = new RacerTimeline(11)
    t.advanceTo(500)
    expect(t.addInput(10, 1, 1)).toBe(500 - RACE_RULES.maxRewindTicks)
  })

  it('applies future inputs when their tick arrives', () => {
    const t = new RacerTimeline(3)
    t.addInput(20, 1, 1)
    t.advanceTo(19)
    expect(t.state.lane).toBe(1)
    t.advanceTo(21)
    expect(t.state.lane).toBe(2)
  })

  it('resets to an authoritative state and replays later inputs', () => {
    const server = new RacerTimeline(8)
    server.advanceTo(300)
    const snapshot = cloneRacerState(server.state)

    // Clients keep a longer history than the server's rewind window, so
    // inputs newer than a (delayed) server state can be replayed.
    const client = new RacerTimeline(8, { maxRewindTicks: 180 })
    client.addInput(250, 1, 1) // the server never saw this one
    client.addInput(320, -1, 2)
    client.advanceTo(360)
    client.resetTo(snapshot, 360)

    server.addInput(320, -1, 2)
    server.advanceTo(360)
    expect(client.state).toEqual(server.state)
  })
})

describe('racer bumps', () => {
  /** A racer at the start line in `lane`, protected from traffic so only bumps matter. */
  const racer = (lane, seed = 5) => createRacerState(seed, lane)

  /** Steps a racer until its slide toward the next lane has covered `px`. */
  const slideInto = (s, dir, px) => {
    moveRacer(s, dir)
    const from = s.x
    while (Math.abs(s.x - from) < px) stepRacer(s)
    return s
  }

  it('starts racers one per lane, left to right', () => {
    expect([0, 1, 2, 3].map(startLaneFor)).toEqual([0, 1, 2, 3])
    // More racers than lanes only wraps (the server caps rooms at laneCount).
    expect(startLaneFor(R.laneCount)).toBe(0)
    const a = createRacerState(1, startLaneFor(0))
    const b = createRacerState(1, startLaneFor(3))
    expect(a.x).toBe(laneX(0))
    expect(b.x).toBe(laneX(3))
  })

  it('touches only when the hitboxes overlap where everyone sees the cars', () => {
    const a = racer(0)
    const b = racer(1)
    // Side by side in neighbouring lanes: no contact.
    expect(racersOverlap(a, b)).toBe(false)

    // Same lane, same distance: contact.
    const c = racer(0)
    expect(racersOverlap(a, c)).toBe(true)

    // Same lane, far apart (the gap is drawn x relativeSpeed): no contact.
    const height = R.playerHeight - R.playerInsetY * 2
    c.distance = a.distance + height / R.relativeSpeed + 1
    expect(racersOverlap(a, c)).toBe(false)
    c.distance = a.distance + height / R.relativeSpeed - 1
    expect(racersOverlap(a, c)).toBe(true)
  })

  it('never bumps a protected or finished car', () => {
    const a = racer(0)
    const b = racer(0)
    b.ghost = 0.5
    expect(racersOverlap(a, b)).toBe(false)
    b.ghost = 0
    b.finished = true
    expect(racersOverlap(a, b)).toBe(false)
  })

  it('bounces back the car that changed lane into a rival', () => {
    const a = slideInto(racer(0), 1, 25)
    const b = racer(1)
    b.tick = a.tick
    b.distance = a.distance
    const bumps = findBumps([a, b])
    expect(bumps).toEqual([{ a: 0, b: 1, laneA: 0, laneB: -1 }])
  })

  it('bounces both cars when they change lanes into each other', () => {
    // Neighbours swapping lanes meet halfway, while both are still sliding.
    const a = slideInto(racer(0), 1, 12)
    const b = slideInto(racer(1), -1, 12)
    b.distance = a.distance
    expect(findBumps([a, b])).toEqual([{ a: 0, b: 1, laneA: 0, laneB: 1 }])
  })

  it('treats a bump in the same lane as a rear-end: no bounce', () => {
    const a = racer(1)
    const b = racer(1)
    b.distance = a.distance + 10
    expect(findBumps([a, b])).toEqual([{ a: 0, b: 1, laneA: -1, laneB: -1 }])
  })

  it('bumps each car at most once per tick, in the given order', () => {
    const states = [racer(1), racer(1), racer(1)]
    // 0 and 1 bump; 2 touches both but they are now protected.
    expect(findBumps(states)).toEqual([{ a: 0, b: 1, laneA: -1, laneB: -1 }])
    expect(findBumps([null, racer(1), racer(1)])).toEqual([{ a: 1, b: 2, laneA: -1, laneB: -1 }])
  })

  it('bumps only on a new contact, not cars still touching from the tick before', () => {
    const a = racer(1)
    const b = racer(1)
    b.ghost = 0.5
    // Touching while b is protected: no bump, but the pair is remembered.
    expect(findBumps([a, b])).toEqual([])
    const touching = touchingPairs([a, b])
    expect(touching.size).toBe(1)
    // Protection over, still touching: not a new contact.
    b.ghost = 0
    expect(findBumps([a, b], touching)).toEqual([])
    // Once they have separated, touching again is a bump.
    expect(findBumps([a, b], touchingPairs([racer(0), racer(2)]))).toHaveLength(1)
  })

  it('slows the car without stalling, protects it, then speeds back up', () => {
    const s = racer(1)
    for (let t = 0; t < 120; t++) stepRacer(s)
    const before = s.speed
    applyBump(s)
    expect(s.speed).toBeCloseTo(before * R.bumpSpeedFactor)
    expect(s.stun).toBe(0)
    expect(s.ghost).toBe(R.ghostTime)
    expect(s.bumps).toBe(1)
    expect(s.crashes).toBe(0)
    for (let t = 0; t < 120; t++) stepRacer(s)
    expect(s.speed).toBeCloseTo(courseAt(s.distance / R.unitsPerMeter).speed, 0)
  })

  it('sends a bounced car back to its old lane', () => {
    const s = slideInto(racer(0), 1, 25)
    applyBump(s, 0)
    expect(s.lane).toBe(0)
    for (let t = 0; t < 30; t++) stepRacer(s)
    expect(s.x).toBe(laneX(0))
  })
})

describe('RacerTimeline bumps', () => {
  it('a bump added late gives the same result as one on time', () => {
    const onTime = new RacerTimeline(11, { lane: 2 })
    onTime.advanceTo(40)
    onTime.addBump(40, 1)
    onTime.advanceTo(200)

    const late = new RacerTimeline(11, { lane: 2 })
    late.advanceTo(100)
    // Older than the input rewind window, but still in the stored history.
    expect(40).toBeLessThan(late.earliestTick)
    expect(late.addBump(40, 1)).toBe(40)
    late.advanceTo(200)

    expect(late.state).toEqual(onTime.state)
    expect(late.state.bumps).toBe(1)
  })

  it('keeps historyTicks of states and refuses bumps older than that', () => {
    const t = new RacerTimeline(3)
    t.advanceTo(300)
    expect(t.stateAt(300 - R.historyTicks)).not.toBeNull()
    expect(t.stateAt(300 - R.historyTicks - 1)).toBeNull()
    expect(t.addBump(300 - R.historyTicks - 1)).toBe(-1)
    expect(t.state.bumps).toBe(0)
  })

  it('still clamps late inputs to the shorter rewind window', () => {
    const t = new RacerTimeline(3)
    t.advanceTo(300)
    expect(t.addInput(100, 1)).toBe(300 - R.maxRewindTicks)
  })

  it('counts a bump as a difference when comparing states', () => {
    const a = createRacerState(1)
    const b = cloneRacerState(a)
    b.bumps = 1
    expect(statesMatch(a, b)).toBe(false)
  })
})
