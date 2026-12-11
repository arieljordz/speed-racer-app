import { GAME_STATE } from '../game/engine/GameEngine.js'

// Reloading to apply an update would end the current run, so update and
// offline notices only appear on screens where no run is in progress.
const SAFE_STATES = new Set([GAME_STATE.ready, GAME_STATE.gameOver])

/** True when a PWA notice may be shown without interrupting a run. */
export function canShowPwaNotice(gameState) {
  return SAFE_STATES.has(gameState)
}

// How often a long-open tab checks for a new version.
export const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000
