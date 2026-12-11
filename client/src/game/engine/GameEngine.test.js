import { describe, expect, it, vi } from 'vitest'
import { DIFFICULTY, ENEMY, PLAYER, SCORE, WORLD } from '../config/gameConfig.js'
import { GAME_STATE, GameEngine } from './GameEngine.js'

const STEP = 1 / 60

/**
 * With random() fixed at 0.99 the spawner never makes two-car rows and
 * always picks the last lane, so a player in the middle lane is never hit.
 */
function createEngine({ random = () => 0.99 } = {}) {
  const onStateChange = vi.fn()
  const onHud = vi.fn()
  const onGameOver = vi.fn()
  const engine = new GameEngine({
    onStateChange,
    onHud,
    onGameOver,
    random,
    // No real animation frames in tests; the test calls update() directly.
    loopOptions: { requestFrame: () => 1, cancelFrame: () => {} },
  })
  return { engine, onStateChange, onHud, onGameOver }
}

function run(engine, seconds) {
  const steps = Math.round(seconds / STEP)
  for (let i = 0; i < steps && engine.state === GAME_STATE.running; i++) engine.update(STEP)
}

const activeEnemies = (engine) => engine.enemies.filter((e) => e.active)

describe('GameEngine states', () => {
  it('starts in the ready state with input disabled', () => {
    const { engine } = createEngine()
    expect(engine.state).toBe(GAME_STATE.ready)
    engine.input.press('left', 'keyboard')
    engine.update(STEP)
    expect(engine.player.lane).toBe(PLAYER.startLane)
  })

  it('moves through start, pause and resume', () => {
    const { engine, onStateChange } = createEngine()
    engine.start()
    expect(engine.state).toBe(GAME_STATE.running)
    expect(engine.loop.running).toBe(true)

    engine.pause()
    expect(engine.state).toBe(GAME_STATE.paused)
    expect(engine.loop.running).toBe(false)

    engine.togglePause()
    expect(engine.state).toBe(GAME_STATE.running)
    expect(onStateChange.mock.calls.map((c) => c[0])).toEqual([
      GAME_STATE.running,
      GAME_STATE.paused,
      GAME_STATE.running,
    ])
  })

  it('ignores pause and resume when they do not apply', () => {
    const { engine, onStateChange } = createEngine()
    engine.pause()
    engine.resume()
    engine.togglePause()
    expect(engine.state).toBe(GAME_STATE.ready)
    expect(onStateChange).not.toHaveBeenCalled()
  })

  it('releases held controls when paused', () => {
    const { engine } = createEngine()
    engine.start()
    engine.input.press('right', 'keyboard')
    engine.pause()
    expect(engine.input.isHeld('right')).toBe(false)
  })

  it('stops the loop on destroy', () => {
    const { engine } = createEngine()
    engine.start()
    engine.destroy()
    expect(engine.loop.running).toBe(false)
  })
})

describe('GameEngine gameplay', () => {
  it('applies queued input to the player during update', () => {
    const { engine } = createEngine()
    engine.start()
    engine.input.press('left', 'keyboard')
    engine.update(STEP)
    expect(engine.player.lane).toBe(PLAYER.startLane - 1)
  })

  it('scrolls the road and reports HUD values about ten times a second', () => {
    const { engine, onHud } = createEngine()
    engine.start()
    run(engine, 1)
    expect(engine.road.distance).toBeGreaterThan(DIFFICULTY.startSpeed * 0.99)
    expect(engine.road.distance).toBeLessThan(DIFFICULTY.startSpeed * 1.02)
    // The HUD is throttled to every 0.1 s, so it may trail by up to one interval.
    const last = onHud.mock.lastCall[0]
    expect(last.speed).toBe(engine.speedKmh)
    expect(engine.currentScore - last.score).toBeLessThanOrEqual(3)
    expect(onHud.mock.calls.length).toBeLessThanOrEqual(12)
  })

  it('spawns traffic that scrolls down and is removed off screen', () => {
    const { engine } = createEngine()
    engine.start()
    run(engine, 3)
    expect(activeEnemies(engine).length).toBeGreaterThan(0)

    const enemy = activeEnemies(engine)[0]
    const y = enemy.y
    engine.update(STEP)
    expect(enemy.y).toBeGreaterThan(y)

    run(engine, 60)
    for (const e of activeEnemies(engine)) expect(e.y).toBeLessThanOrEqual(WORLD.height + 10)
    expect(activeEnemies(engine).length).toBeLessThan(ENEMY.poolSize)
  })

  it('counts passed cars and adds the pass bonus to the score', () => {
    const { engine } = createEngine()
    engine.start()
    // A car in the next lane, just above the player.
    engine.spawnEnemy(PLAYER.startLane + 1, engine.player.y - ENEMY.height)
    run(engine, 3)
    expect(engine.score.carsPassed).toBeGreaterThanOrEqual(1)
    const meters = Math.floor(engine.road.distance / SCORE.unitsPerMeter)
    expect(engine.currentScore).toBe(meters + engine.score.carsPassed * SCORE.passBonus)
  })

  it('gets faster the further the player goes', () => {
    const { engine } = createEngine()
    engine.start()
    const startSpeed = engine.difficulty.speed
    run(engine, 30)
    expect(engine.state).toBe(GAME_STATE.running)
    expect(engine.difficulty.speed).toBeGreaterThan(startSpeed)
    expect(engine.difficulty.speed).toBeLessThanOrEqual(DIFFICULTY.maxSpeed)
  })
})

describe('GameEngine collisions and game over', () => {
  function crash() {
    const ctx = createEngine()
    const { engine } = ctx
    engine.start()
    // A car directly above the player in the same lane.
    engine.spawnEnemy(engine.player.lane, engine.player.y - ENEMY.height - 2)
    run(engine, 2)
    return ctx
  }

  it('ends the run when the player hits a car', () => {
    const { engine, onGameOver } = crash()
    expect(engine.state).toBe(GAME_STATE.gameOver)
    expect(engine.loop.running).toBe(false)
    expect(engine.crash).not.toBeNull()
    expect(onGameOver).toHaveBeenCalledTimes(1)
    expect(onGameOver).toHaveBeenCalledWith({
      score: engine.currentScore,
      distance: engine.distanceMeters,
      carsPassed: engine.score.carsPassed,
    })
  })

  it('does not end the run when a car passes in another lane', () => {
    const { engine } = createEngine()
    engine.start()
    engine.spawnEnemy(PLAYER.startLane - 1, engine.player.y - ENEMY.height - 2)
    run(engine, 3)
    expect(engine.state).toBe(GAME_STATE.running)
  })

  it('ends the run when the player changes lane into a car', () => {
    const { engine } = createEngine()
    engine.start()
    // A car level with the player in the lane to the left.
    engine.spawnEnemy(PLAYER.startLane - 1, engine.player.y)
    engine.input.press('left', 'keyboard')
    run(engine, 0.5)
    expect(engine.state).toBe(GAME_STATE.gameOver)
  })

  it('ignores input and pause after game over', () => {
    const { engine } = crash()
    engine.input.press('left', 'keyboard')
    engine.togglePause()
    expect(engine.state).toBe(GAME_STATE.gameOver)
    expect(engine.input.moveQueue.length).toBe(0)
  })

  it('restarts with a clean run', () => {
    const { engine } = crash()
    engine.start()
    expect(engine.state).toBe(GAME_STATE.running)
    expect(engine.road.distance).toBe(0)
    expect(engine.score.carsPassed).toBe(0)
    expect(engine.crash).toBeNull()
    expect(activeEnemies(engine)).toHaveLength(0)
    expect(engine.player.lane).toBe(PLAYER.startLane)
    expect(engine.difficulty.speed).toBe(DIFFICULTY.startSpeed)
  })

  it('returns to the menu', () => {
    const { engine } = crash()
    engine.returnToMenu()
    expect(engine.state).toBe(GAME_STATE.ready)
    expect(activeEnemies(engine)).toHaveLength(0)
  })
})
