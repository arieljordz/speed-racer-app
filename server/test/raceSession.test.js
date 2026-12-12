import { describe, expect, it } from 'vitest'
import { RaceSession } from '../src/race/RaceSession.js'
import { RACE_RULES } from '../src/race/raceSim.js'

const STEP_MS = RACE_RULES.step * 1000

function makeRace(entrants = ['a', 'b']) {
  return new RaceSession({
    raceId: 'race-1',
    seed: 1234,
    startAt: 1000,
    entrants: entrants.map((id) => ({ id, name: id.toUpperCase(), racerId: 'classic' })),
    finishWindowMs: 10_000,
    maxRaceMs: 240_000,
  })
}

/** Runs the race in 50 ms server ticks until it should end. */
function runToEnd(race, { onTick } = {}) {
  let now = race.startAt
  const finishes = []
  while (!race.endReason(now) && now < race.startAt + 300_000) {
    now += 50
    onTick?.(now)
    finishes.push(...race.update(now))
  }
  return { now, finishes, rankings: race.end(now) }
}

describe('RaceSession', () => {
  it('derives the tick from the clock', () => {
    const race = makeRace()
    expect(race.currentTick(500)).toBe(0)
    expect(race.currentTick(1000 + STEP_MS * 10.5)).toBe(10)
  })

  it('only accepts inputs from racers, while racing, in order', () => {
    const race = makeRace()
    expect(race.handleInput('a', { seq: 1, tick: 0, dir: 1 }, 900)).toBe('not_started')
    expect(race.handleInput('zz', { seq: 1, tick: 5, dir: 1 }, 1100)).toBe('not_in_race')
    expect(race.handleInput('a', { seq: 1, tick: 5, dir: 1 }, 1100)).toBeNull()
    expect(race.handleInput('a', { seq: 1, tick: 6, dir: 1 }, 1100)).toBe('duplicate')
    // A second move stamped at the same tick goes to the next tick.
    expect(race.handleInput('a', { seq: 2, tick: 5, dir: -1 }, 1100)).toBeNull()
    expect(race.racers.get('a').lastTick).toBe(6)
  })

  it('clamps inputs from a clock that runs ahead', () => {
    const race = makeRace()
    const now = 1000 + STEP_MS * 100
    race.handleInput('a', { seq: 1, tick: 5000, dir: 1 }, now)
    expect(race.racers.get('a').lastTick).toBe(100)
  })

  it('applies pedal changes in order and only to the sender’s car', () => {
    const race = makeRace()
    expect(race.handlePedal('a', { seq: 1, tick: 0, pedal: 1 }, 900)).toBe('not_started')
    expect(race.handlePedal('a', { seq: 1, tick: 2, pedal: 1 }, 1100)).toBeNull()
    expect(race.handlePedal('a', { seq: 1, tick: 3, pedal: 0 }, 1100)).toBe('duplicate')
    // Lane changes and pedals share the sequence.
    expect(race.handleInput('a', { seq: 2, tick: 3, dir: 1 }, 1100)).toBeNull()
    // A pedal change stamped before the last one lands at the same tick, after it.
    expect(race.handlePedal('a', { seq: 3, tick: 1, pedal: -1 }, 1100)).toBeNull()
    expect(race.racers.get('a').lastPedalTick).toBe(2)
    race.update(1000 + STEP_MS * 60)
    expect(race.racers.get('a').timeline.state.pedal).toBe(-1)
    expect(race.racers.get('b').timeline.state.pedal).toBe(0)
    expect(race.racers.get('a').timeline.state.distance).toBeLessThan(race.racers.get('b').timeline.state.distance)
  })

  it('moves only the sender’s car', () => {
    const race = makeRace()
    race.handleInput('a', { seq: 1, tick: 1, dir: -1 }, 1100)
    race.update(1500)
    expect(race.racers.get('a').timeline.state.lane).toBe(0)
    expect(race.racers.get('b').timeline.state.lane).toBe(1)
  })

  it('runs to the finish and ranks by finish time', () => {
    const race = makeRace(['a', 'b', 'c'])
    // c crashes on purpose less: give it a head start by dodging nothing
    // and a ghost; a leaves mid-race.
    race.racers.get('c').timeline.state.ghost = 1e9
    let left = false
    const { finishes, rankings } = runToEnd(race, {
      onTick: (now) => {
        if (!left && now > race.startAt + 5000) {
          race.markLeft('a')
          left = true
        }
      },
    })
    expect(finishes.map((r) => r.id)).toContain('c')
    expect(rankings[0]).toMatchObject({ id: 'c', status: 'finished', place: 1 })
    expect(rankings.at(-1)).toMatchObject({ id: 'a', status: 'left' })
    const times = rankings.filter((r) => r.status === 'finished').map((r) => r.finishTime)
    expect(times).toEqual([...times].sort((x, y) => x - y))
  })

  it('rejects inputs after finishing and records each finish once', () => {
    const race = makeRace(['a'])
    race.racers.get('a').timeline.state.ghost = 1e9
    const { finishes } = runToEnd(race)
    expect(finishes).toHaveLength(1)
    expect(race.update(race.startAt + 400_000)).toEqual([])
    expect(race.handleInput('a', { seq: 9, tick: 1, dir: 1 }, race.startAt + 400_000)).toBe('race_over')
  })

  it('ends when everyone has left', () => {
    const race = makeRace()
    race.markLeft('a')
    race.markLeft('b')
    expect(race.endReason(2000)).toBe('abandoned')
  })
})
