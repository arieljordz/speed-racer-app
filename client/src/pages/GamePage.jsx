import { useState } from 'react'
import { GameCanvas } from '../components/GameCanvas.jsx'
import { GameHUD } from '../components/GameHUD.jsx'
import { GameOver } from '../components/GameOver.jsx'
import { MainMenu } from '../components/MainMenu.jsx'
import { MobileControls } from '../components/MobileControls.jsx'
import { PauseOverlay } from '../components/PauseOverlay.jsx'
import { GAME_STATE } from '../game/engine/GameEngine.js'
import { useGameEngine } from '../hooks/useGameEngine.js'
import { useIsTouchDevice } from '../hooks/useIsTouchDevice.js'
import { loadProgress, recordScore } from '../services/localProgress.js'

export function GamePage() {
  const [bestScore, setBestScore] = useState(() => loadProgress().bestScore)
  const [lastRun, setLastRun] = useState(null)

  const { engine, gameState, hud } = useGameEngine({
    onGameOver: (result) => {
      const { bestScore: best, isNewBest } = recordScore(result.score)
      setBestScore(best)
      setLastRun({ result, isNewBest })
    },
  })
  const isTouch = useIsTouchDevice()

  const inRun = gameState === GAME_STATE.running || gameState === GAME_STATE.paused

  return (
    <main className="game-layout" data-touch={isTouch ? '' : undefined}>
      <GameCanvas engine={engine}>
        {gameState !== GAME_STATE.ready && (
          <GameHUD
            score={hud.score}
            best={bestScore}
            speed={hud.speed}
            showPause={inRun}
            onPause={() => engine.pause()}
          />
        )}
        {gameState === GAME_STATE.ready && <MainMenu isTouch={isTouch} bestScore={bestScore} onStart={() => engine.start()} />}
        {gameState === GAME_STATE.paused && <PauseOverlay onResume={() => engine.resume()} />}
        {gameState === GAME_STATE.gameOver && lastRun && (
          <GameOver
            result={lastRun.result}
            bestScore={bestScore}
            isNewBest={lastRun.isNewBest}
            onRestart={() => engine.start()}
            onMenu={() => engine.returnToMenu()}
          />
        )}
      </GameCanvas>
      {isTouch && <MobileControls input={engine.input} />}
    </main>
  )
}
