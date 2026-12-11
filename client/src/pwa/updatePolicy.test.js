import { describe, expect, it } from 'vitest'
import { GAME_STATE } from '../game/engine/GameEngine.js'
import { canShowPwaNotice } from './updatePolicy.js'

describe('canShowPwaNotice', () => {
  it('allows notices on the menu and game over screens', () => {
    expect(canShowPwaNotice(GAME_STATE.ready)).toBe(true)
    expect(canShowPwaNotice(GAME_STATE.gameOver)).toBe(true)
  })

  it('never interrupts a run, even when paused', () => {
    expect(canShowPwaNotice(GAME_STATE.running)).toBe(false)
    expect(canShowPwaNotice(GAME_STATE.paused)).toBe(false)
    expect(canShowPwaNotice(GAME_STATE.crashing)).toBe(false)
  })
})
