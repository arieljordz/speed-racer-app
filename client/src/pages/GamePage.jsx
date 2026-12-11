import { GameCanvas } from '../components/GameCanvas.jsx'
import { GameHUD } from '../components/GameHUD.jsx'
import { MainMenu } from '../components/MainMenu.jsx'
import { MobileControls } from '../components/MobileControls.jsx'
import { PauseOverlay } from '../components/PauseOverlay.jsx'
import { GAME_STATE } from '../game/engine/GameEngine.js'
import { useGameEngine } from '../hooks/useGameEngine.js'
import { useIsTouchDevice } from '../hooks/useIsTouchDevice.js'

export function GamePage() {
  const { engine, gameState, hud } = useGameEngine()
  const isTouch = useIsTouchDevice()

  return (
    <main className="game-layout" data-touch={isTouch ? '' : undefined}>
      <GameCanvas engine={engine}>
        {gameState !== GAME_STATE.ready && (
          <GameHUD distance={hud.distance} speed={hud.speed} onPause={() => engine?.pause()} />
        )}
        {gameState === GAME_STATE.ready && <MainMenu isTouch={isTouch} onStart={() => engine?.start()} />}
        {gameState === GAME_STATE.paused && <PauseOverlay onResume={() => engine?.resume()} />}
      </GameCanvas>
      {isTouch && <MobileControls input={engine?.input} />}
    </main>
  )
}
