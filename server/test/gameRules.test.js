// The server checks scores using its own copy of the game rules, because
// it is deployed without the client. This test fails if the copies drift.
import { describe, expect, it } from 'vitest'
import { DIFFICULTY, ENEMY, ROAD, SCORE, SPEED_CONTROL } from '../../client/src/game/config/gameConfig.js'
import { RACER_IDS as CLIENT_RACER_IDS } from '../../client/src/game/config/racers.js'
import { RACER_IDS, RULES } from '../src/config/gameRules.js'
import { checkRunPlausibility } from '../src/services/scoreValidation.js'

describe('server game rules', () => {
  it('match the client game config', () => {
    expect(RULES).toEqual({
      unitsPerMeter: SCORE.unitsPerMeter,
      passBonus: SCORE.passBonus,
      startSpeed: DIFFICULTY.startSpeed,
      maxSpeed: DIFFICULTY.maxSpeed,
      rampDistance: DIFFICULTY.rampDistance,
      laneCount: ROAD.laneCount,
      relativeSpeed: ENEMY.relativeSpeed,
      minRowGap: ENEMY.minRowGap,
      firstRowGap: ENEMY.firstRowGap,
      boostFactor: SPEED_CONTROL.boostFactor,
      brakeFactor: SPEED_CONTROL.brakeFactor,
      maxBoostSpeed: SPEED_CONTROL.maxBoostSpeed,
      maxMultiplier: SPEED_CONTROL.maxMultiplier,
      minMultiplier: SPEED_CONTROL.minMultiplier,
    })
  })

  it('know the same racers as the client', () => {
    expect(RACER_IDS).toEqual([...CLIENT_RACER_IDS])
  })
})

describe('real game runs', () => {
  // Plays the actual client engine and checks the server accepts the result.
  async function playFor(seconds, pedal = null) {
    const { GameEngine, GAME_STATE } = await import('../../client/src/game/engine/GameEngine.js')
    let result = null
    const engine = new GameEngine({
      // Same trick as the client tests: traffic always uses the last lane,
      // so the player in the middle lane survives.
      random: () => 0.99,
      onGameOver: (r) => (result = r),
      loopOptions: { requestFrame: () => 1, cancelFrame: () => {} },
    })
    engine.start()
    if (pedal) engine.input.press(pedal, 'keyboard')
    const steps = Math.round(seconds * 60)
    for (let i = 0; i < steps && engine.state === GAME_STATE.running; i++) engine.update(1 / 60)
    engine.beginCrash({ x: engine.player.x, y: engine.player.y - 32, height: 32 })
    for (let i = 0; i < 120 && engine.state !== GAME_STATE.gameOver; i++) engine.update(1 / 60)
    return result
  }

  it.each([
    [30, 'gas'],
    [90, 'gas'],
    [30, 'brake'],
    [90, 'brake'],
  ])('accepts a %i second run holding %s', async (seconds, pedal) => {
    const result = await playFor(seconds, pedal)
    expect(checkRunPlausibility(result)).toBeNull()
  })

  it.each([5, 30, 90, 240])('accepts a %i second run', async (seconds) => {
    const result = await playFor(seconds)
    expect(result.duration).toBeCloseTo(seconds, 1)
    expect(checkRunPlausibility(result)).toBeNull()
  })
})
