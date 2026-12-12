import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import {
  FINISH_UNITS,
  PLAYER_Y,
  RACE_RULES,
  RacerTimeline,
  cloneRacerState,
  createRacerState,
  laneX,
  moveRacer,
  statesMatch,
  stepRacer,
} from '../src/race/raceSim.js'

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
