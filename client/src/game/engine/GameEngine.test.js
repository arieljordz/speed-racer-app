import { describe, expect, it, vi } from 'vitest'
import { DIFFICULTY, EFFECTS, ENEMY, PLAYER, ROAD, SCORE, SPEED_CONTROL, WORLD } from '../config/gameConfig.js'
import { ENEMY_MODELS } from '../render/sprites.js'
import { GAME_EVENT, GAME_STATE, GameEngine } from './GameEngine.js'

const STEP = 1 / 60

/**
 * With random() fixed at 0.99 the spawner never makes two-car rows and
 * always picks the last lane, so a player in the middle lane is never hit.
 */
function createEngine({ random = () => 0.99 } = {}) {
  const onStateChange = vi.fn()
  const onHud = vi.fn()
  const onGameOver = vi.fn()
  const onEvent = vi.fn()
  const engine = new GameEngine({
    onStateChange,
    onHud,
    onGameOver,
    onEvent,
    random,
    // No real animation frames in tests; the test calls update() directly.
    loopOptions: { requestFrame: () => 1, cancelFrame: () => {} },
  })
  return { engine, onStateChange, onHud, onGameOver, onEvent }
}

/** Advance the simulation while the game is running or animating a crash. */
function run(engine, seconds) {
  const steps = Math.round(seconds / STEP)
  for (let i = 0; i < steps; i++) {
    if (engine.state !== GAME_STATE.running && engine.state !== GAME_STATE.crashing) break
    engine.update(STEP)
  }
}

const events = (onEvent) => onEvent.mock.calls.map((c) => c[0])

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

  it('reports the run duration in seconds of play, excluding the crash', () => {
    const { engine, onGameOver } = createEngine()
    engine.start()
    run(engine, 20)
    expect(engine.result).toMatchObject({ duration: 20, gameMode: 'classic' })

    engine.beginCrash({ x: engine.player.x, y: engine.player.y - ENEMY.height, height: ENEMY.height })
    run(engine, EFFECTS.crashDuration + 0.5)
    expect(onGameOver.mock.calls[0][0].duration).toBe(20)

    engine.start()
    expect(engine.result.duration).toBe(0)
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
      duration: engine.result.duration,
      gameMode: 'classic',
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
    run(engine, 2)
    expect(engine.state).toBe(GAME_STATE.gameOver)
  })

  it('animates the crash before showing game over', () => {
    const { engine, onGameOver } = createEngine()
    engine.start()
    engine.spawnEnemy(engine.player.lane, engine.player.y - ENEMY.height - 2)
    for (let i = 0; i < 30 && engine.state === GAME_STATE.running; i++) engine.update(STEP)
    expect(engine.state).toBe(GAME_STATE.crashing)
    expect(onGameOver).not.toHaveBeenCalled()

    // Nothing moves while the crash plays out, and input is ignored.
    const distance = engine.road.distance
    const playerX = engine.player.x
    engine.input.press('left', 'keyboard')
    engine.togglePause()
    run(engine, EFFECTS.crashDuration / 2)
    expect(engine.state).toBe(GAME_STATE.crashing)
    expect(engine.road.distance).toBe(distance)
    expect(engine.player.x).toBe(playerX)

    run(engine, EFFECTS.crashDuration)
    expect(engine.state).toBe(GAME_STATE.gameOver)
    expect(onGameOver).toHaveBeenCalledTimes(1)
  })

  it('lets the player skip the crash, but not in its first moments', () => {
    const { engine, onGameOver } = createEngine()
    engine.start()
    engine.skipCrash()
    expect(engine.state).toBe(GAME_STATE.running)
    const enemy = engine.spawnEnemy(engine.player.lane, engine.player.y - ENEMY.height - 2)
    for (let i = 0; i < 30 && engine.state === GAME_STATE.running; i++) engine.update(STEP)
    expect(engine.crash.enemy).toBe(enemy)

    engine.skipCrash()
    expect(engine.state).toBe(GAME_STATE.crashing)
    run(engine, EFFECTS.crashSkipAfter + STEP)
    engine.skipCrash()
    engine.skipCrash()
    expect(engine.state).toBe(GAME_STATE.gameOver)
    expect(onGameOver).toHaveBeenCalledTimes(1)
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

describe('GameEngine events and effects', () => {
  it('reports start, move, pass, crash and game over events', () => {
    const { engine, onEvent } = createEngine()
    engine.start()
    expect(events(onEvent)).toEqual([GAME_EVENT.start])

    // Tap right until the last lane.
    for (let lane = PLAYER.startLane; lane < ROAD.laneCount - 1; lane++) {
      engine.input.press('right', 'keyboard')
      engine.input.release('right', 'keyboard')
      engine.update(STEP)
    }
    expect(events(onEvent)).toContain(GAME_EVENT.move)

    // Moving right again from the last lane is not a move.
    onEvent.mockClear()
    engine.input.press('right', 'keyboard')
    engine.update(STEP)
    expect(events(onEvent)).not.toContain(GAME_EVENT.move)
    engine.input.release('right', 'keyboard')

    engine.spawnEnemy(0, engine.player.y - ENEMY.height)
    run(engine, 3)
    expect(events(onEvent)).toContain(GAME_EVENT.pass)

    engine.spawnEnemy(engine.player.lane, engine.player.y - ENEMY.height - 2)
    run(engine, 3)
    const all = events(onEvent)
    expect(all.indexOf(GAME_EVENT.crash)).toBeLessThan(all.indexOf(GAME_EVENT.gameOver))
  })

  it('shows a score popup when a car is passed, then removes it', () => {
    const { engine } = createEngine()
    engine.start()
    engine.spawnEnemy(PLAYER.startLane + 1, engine.player.y - ENEMY.height)
    let shown = false
    for (let i = 0; i < 240; i++) {
      engine.update(STEP)
      if (engine.popups.some((p) => p.active && p.text === `+${SCORE.passBonus}`)) shown = true
    }
    expect(shown).toBe(true)
    expect(engine.popups.every((p) => !p.active)).toBe(true)
  })

  it('gives enemy cars a known model', () => {
    const { engine } = createEngine({ random: () => 0.5 })
    engine.start()
    run(engine, 5)
    for (const enemy of activeEnemies(engine)) expect(ENEMY_MODELS).toContain(enemy.model)
  })
})

describe('player racer', () => {
  it('uses the default racer, falls back for unknown IDs and filters traffic colours', () => {
    const engine = new GameEngine({ loopOptions: { requestFrame: () => 1, cancelFrame: () => {} } })
    expect(engine.racer.id).toBe('classic')

    engine.setRacer('workhorse')
    expect(engine.racer.name).toBe('Gus')
    expect(engine.spawner.colors).not.toContain('#ffd23f')

    engine.setRacer('mystery')
    expect(engine.racer.id).toBe('classic')
    expect(engine.spawner.colors).toContain('#ffd23f')
  })
})

describe('visual motion', () => {
  const loopOptions = { requestFrame: () => 1, cancelFrame: () => {} }

  it('puffs exhaust while running, but not with reduced motion', () => {
    const engine = new GameEngine({ loopOptions })
    engine.start()
    for (let i = 0; i < 30; i++) engine.update(1 / 60)
    expect(engine.exhaust.some((p) => p.active)).toBe(true)

    const calm = new GameEngine({ loopOptions, reducedMotion: true })
    calm.start()
    for (let i = 0; i < 30; i++) calm.update(1 / 60)
    expect(calm.exhaust.some((p) => p.active)).toBe(false)
  })

  it('never changes gameplay: same seed, same traffic and score with or without motion', () => {
    const play = (reducedMotion) => {
      let seed = 42
      const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
      const engine = new GameEngine({ loopOptions, random, reducedMotion })
      engine.start()
      for (let i = 0; i < 600 && engine.state === GAME_STATE.running; i++) engine.update(1 / 60)
      return { score: engine.currentScore, lanes: engine.enemies.filter((e) => e.active).map((e) => [e.lane, e.y]) }
    }
    expect(play(false)).toEqual(play(true))
  })

  it('reports speed as a 0..1 fraction', () => {
    const engine = new GameEngine({ loopOptions })
    engine.start()
    expect(engine.speedFraction).toBe(0)
    engine.speed = DIFFICULTY.maxSpeed * 2
    expect(engine.speedFraction).toBe(1)
  })
})

describe('accelerate and brake', () => {
  const loopOptions = { requestFrame: () => 1, cancelFrame: () => {} }
  const run = (pedal, seconds) => {
    const engine = new GameEngine({ random: () => 0.99, loopOptions })
    engine.start()
    if (pedal) engine.input.press(pedal, 'keyboard')
    for (let i = 0; i < seconds * 60 && engine.state === GAME_STATE.running; i++) engine.update(1 / 60)
    return engine
  }

  it('cruises at the difficulty speed with no pedal, scoring 1 point per meter', () => {
    const engine = run(null, 5)
    expect(engine.speed).toBe(engine.difficulty.speed)
    expect(engine.multiplier).toBe(1)
    expect(engine.currentScore).toBe(engine.distanceMeters + engine.score.carsPassed * SCORE.passBonus)
  })

  it('accelerates to full boost in about a second and scores double', () => {
    const engine = run('gas', 1.1)
    expect(engine.speed).toBeCloseTo(engine.difficulty.speed * SPEED_CONTROL.boostFactor, 5)
    expect(engine.multiplier).toBeCloseTo(SPEED_CONTROL.maxMultiplier, 5)
    expect(engine.currentScore).toBeGreaterThan(engine.distanceMeters)
  })

  it('brakes to half speed and scores less', () => {
    const engine = run('brake', 0.6)
    expect(engine.speed).toBeCloseTo(engine.difficulty.speed * SPEED_CONTROL.brakeFactor, 5)
    expect(engine.multiplier).toBeCloseTo(SPEED_CONTROL.minMultiplier, 5)
    expect(engine.braking).toBe(true)
    expect(engine.currentScore).toBeLessThan(engine.distanceMeters)
  })

  it('eases back to cruise after letting go', () => {
    const engine = run('gas', 1.1)
    engine.input.release('gas', 'keyboard')
    for (let i = 0; i < 60; i++) engine.update(1 / 60)
    expect(engine.speedControl.factor).toBe(1)
  })

  it('reports the multiplier to the HUD', () => {
    const onHud = vi.fn()
    const engine = new GameEngine({ onHud, random: () => 0.99, loopOptions })
    engine.start()
    engine.input.press('gas', 'keyboard')
    for (let i = 0; i < 90; i++) engine.update(1 / 60)
    expect(onHud.mock.lastCall[0].multiplier).toBe(2)
  })
})
