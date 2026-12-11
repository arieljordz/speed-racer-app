import { useEffect, useState } from 'react'
import { GAME_STATE, GameEngine } from '../game/engine/GameEngine.js'

/**
 * Creates the game engine for the lifetime of the component and wires up
 * the window-level listeners it needs: keyboard input and auto-pause when
 * the page is hidden or loses focus.
 */
export function useGameEngine() {
  const [gameState, setGameState] = useState(GAME_STATE.ready)
  const [hud, setHud] = useState({ distance: 0, speed: 0 })
  // The constructor has no side effects (no listeners, no animation frames),
  // so it is safe to create here. Listeners are attached in the effect below.
  const [engine] = useState(() => new GameEngine({ onStateChange: setGameState, onHud: setHud }))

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

  return { engine, gameState, hud }
}
