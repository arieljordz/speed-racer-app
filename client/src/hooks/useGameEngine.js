import { useEffect, useState } from 'react'
import { GAME_STATE, GameEngine } from '../game/engine/GameEngine.js'

/**
 * Creates the game engine for the lifetime of the component and wires up
 * the window-level listeners it needs: keyboard input and auto-pause when
 * the page is hidden or loses focus.
 *
 * `stateSerial` increases on every state change, so UI can tell whether
 * something it opened (e.g. a settings panel) belongs to the current state.
 *
 * @param {{
 *   onGameOver?: (result: { score: number, distance: number, carsPassed: number }) => void,
 *   onEvent?: (type: string) => void,
 *   reducedMotion?: boolean,
 * }} options
 */
export function useGameEngine({ onGameOver, onEvent, reducedMotion = false } = {}) {
  const [stateInfo, setStateInfo] = useState({ state: GAME_STATE.ready, serial: 0 })
  const [hud, setHud] = useState({ score: 0, speed: 0, distance: 0 })

  // The constructor has no side effects (no listeners, no animation frames),
  // so it is safe to create here. Listeners are attached in the effect below.
  const [engine] = useState(
    () =>
      new GameEngine({
        onStateChange: (state) => setStateInfo((prev) => ({ state, serial: prev.serial + 1 })),
        onHud: setHud,
      }),
  )

  // The engine lives across renders, so keep its callbacks current.
  useEffect(() => {
    engine.setGameOverHandler(onGameOver)
    engine.setEventHandler(onEvent)
  }, [engine, onGameOver, onEvent])

  useEffect(() => {
    engine.setReducedMotion(reducedMotion)
  }, [engine, reducedMotion])

  useEffect(() => {
    const detachKeyboard = engine.input.attachKeyboard(window)

    // Never resume automatically: the player resumes explicitly.
    const onVisibilityChange = () => {
      if (document.hidden) engine.pause()
    }
    const onWindowBlur = () => engine.pause()
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('blur', onWindowBlur)

    return () => {
      detachKeyboard()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('blur', onWindowBlur)
      engine.destroy()
    }
  }, [engine])

  return { engine, gameState: stateInfo.state, stateSerial: stateInfo.serial, hud }
}
