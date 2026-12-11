import { describe, expect, it } from 'vitest'
import { ENEMY, ROAD } from '../config/gameConfig.js'
import { SpawnManager } from './SpawnManager.js'

const STEP = 1 / 60

/** Small deterministic PRNG so failures are reproducible. */
function seededRandom(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Runs the spawner and groups spawned cars into rows. Each row records its
 * lanes and its position in a frame that moves with the traffic, so the
 * distance between rows can be compared directly.
 */
function simulate({ seed = 1, seconds = 300, screenSpeed = 120, gapTime = 0.65, doubleChance = 0.5 } = {}) {
  const spawner = new SpawnManager({ random: seededRandom(seed) })
  const difficulty = { gapTime, doubleChance }
  const rows = []
  let travelled = 0
  const steps = Math.round(seconds / STEP)
  for (let i = 0; i < steps; i++) {
    travelled += screenSpeed * STEP
    let row = null
    spawner.update(STEP, screenSpeed, difficulty, (lane, y, color) => {
      if (!row) {
        row = { lanes: [], position: y - travelled, colors: [] }
        rows.push(row)
      }
      row.lanes.push(lane)
      row.colors.push(color)
    })
  }
  return rows
}

describe('SpawnManager', () => {
  it('only spawns in valid lanes, with one or two cars per row', () => {
    const rows = simulate({ seed: 7 })
    expect(rows.length).toBeGreaterThan(100)
    for (const row of rows) {
      expect(row.lanes.length).toBeGreaterThanOrEqual(1)
      expect(row.lanes.length).toBeLessThan(ROAD.laneCount)
      expect(new Set(row.lanes).size).toBe(row.lanes.length)
      for (const lane of row.lanes) {
        expect(Number.isInteger(lane)).toBe(true)
        expect(lane).toBeGreaterThanOrEqual(0)
        expect(lane).toBeLessThan(ROAD.laneCount)
      }
    }
  })

  it('always leaves a lane free through two consecutive rows', () => {
    for (const seed of [1, 2, 3, 42, 99]) {
      const rows = simulate({ seed, doubleChance: 0.9 })
      for (let i = 1; i < rows.length; i++) {
        const blocked = new Set([...rows[i - 1].lanes, ...rows[i].lanes])
        expect(blocked.size).toBeLessThan(ROAD.laneCount)
      }
    }
  })

  it('keeps rows far enough apart for the player to fit between them', () => {
    for (const screenSpeed of [60, 120, 200]) {
      const rows = simulate({ seed: 5, screenSpeed, gapTime: 0.1 }) // gap time forced very short
      for (let i = 1; i < rows.length; i++) {
        const gap = rows[i - 1].position - rows[i].position
        expect(gap).toBeGreaterThanOrEqual(ENEMY.minRowGap - 1e-6)
      }
    }
  })

  it('spawns cars above the visible area', () => {
    const spawner = new SpawnManager({ random: seededRandom(3) })
    const ys = []
    for (let i = 0; i < 2000; i++) {
      spawner.update(STEP, 150, { gapTime: 0.65, doubleChance: 0.3 }, (lane, y) => ys.push(y))
    }
    for (const y of ys) {
      expect(y).toBeLessThan(0)
      expect(y).toBeGreaterThanOrEqual(-ENEMY.height)
    }
  })

  it('spawns single cars only when two-car rows are disabled', () => {
    const rows = simulate({ seed: 11, doubleChance: 0 })
    expect(rows.every((row) => row.lanes.length === 1)).toBe(true)
  })

  it('waits for the first-row gap before spawning', () => {
    const spawner = new SpawnManager({ random: seededRandom(1) })
    let spawned = 0
    const speed = 100
    const stepsBeforeFirstRow = Math.floor(ENEMY.firstRowGap / (speed * STEP)) - 1
    for (let i = 0; i < stepsBeforeFirstRow; i++) {
      spawner.update(STEP, speed, { gapTime: 1, doubleChance: 0 }, () => spawned++)
    }
    expect(spawned).toBe(0)
  })

  it('does not give consecutive cars the same colour', () => {
    const rows = simulate({ seed: 4 })
    const colors = rows.flatMap((row) => row.colors)
    for (let i = 1; i < colors.length; i++) expect(colors[i]).not.toBe(colors[i - 1])
  })
})

describe('traffic colours and the player racer', () => {
  it('never uses an excluded colour', () => {
    const spawner = new SpawnManager({ random: seededRandom(7) })
    spawner.setExcludedColors(['#ffd23f', '#ff8c1a'])
    const seen = new Set()
    for (let i = 0; i < 500; i++) seen.add(spawner.nextColor())
    expect(seen.has('#ffd23f')).toBe(false)
    expect(seen.has('#ff8c1a')).toBe(false)
    expect(seen.size).toBe(ENEMY.colors.length - 2)
  })

  it('keeps all colours when too few would remain', () => {
    const spawner = new SpawnManager({ random: seededRandom(3) })
    spawner.setExcludedColors(ENEMY.colors.slice(1))
    expect(spawner.colors).toEqual(ENEMY.colors)
  })
})
