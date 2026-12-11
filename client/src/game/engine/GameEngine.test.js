import { describe, expect, it, vi } from 'vitest'
import { PLAYER, SPEED } from '../config/gameConfig.js'
import { GAME_STATE, GameEngine } from './GameEngine.js'

const STEP = 1 / 60

function createEngine() {
  const onStateChange = vi.fn()
  const onHud = vi.fn()
  const engine = new GameEngine({
    onStateChange,
    onHud,
    // No real animation frames in tests; the test calls update() directly.
    loopOptions: { requestFrame: () => 1, cancelFrame: () => {} },
  })
  return { engine, onStateChange, onHud }
}

describe('GameEngine', () => {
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

  it('applies queued input to the player during update', () => {
    const { engine } = createEngine()
    engine.start()
    engine.input.press('left', 'keyboard')
    engine.update(STEP)
    expect(engine.player.lane).toBe(PLAYER.startLane - 1)
  })

  it('releases held controls when paused', () => {
    const { engine } = createEngine()
    engine.start()
    engine.input.press('right', 'keyboard')
    engine.pause()
    expect(engine.input.isHeld('right')).toBe(false)
  })

  it('scrolls the road at the starting speed and reports distance', () => {
    const { engine, onHud } = createEngine()
    engine.start()
    for (let i = 0; i < 60; i++) engine.update(STEP)
    expect(engine.road.distance).toBeCloseTo(SPEED.start, 5)
    // The HUD is throttled to every 0.1 s, so it may trail by up to one interval.
    const last = onHud.mock.lastCall[0]
    expect(last.speed).toBe(engine.speedKmh)
    expect(engine.distanceMeters - last.distance).toBeLessThanOrEqual(2)
    expect(onHud.mock.calls.length).toBeLessThanOrEqual(12) // about 10 per second, not 60
  })

  it('resets the run on start', () => {
    const { engine } = createEngine()
    engine.start()
    engine.input.press('left', 'keyboard')
    for (let i = 0; i < 30; i++) engine.update(STEP)
    engine.pause()
    engine.start()
    expect(engine.road.distance).toBe(0)
    expect(engine.player.lane).toBe(PLAYER.startLane)
  })

  it('stops the loop on destroy', () => {
    const { engine } = createEngine()
    engine.start()
    engine.destroy()
    expect(engine.loop.running).toBe(false)
  })
})
