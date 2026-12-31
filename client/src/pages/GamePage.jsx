import { useEffect, useRef, useState } from 'react'
import { AccountPanel } from '../components/AccountPanel.jsx'
import { GameCanvas } from '../components/GameCanvas.jsx'
import { GameHUD } from '../components/GameHUD.jsx'
import { GameOver } from '../components/GameOver.jsx'
import { Garage } from '../components/Garage.jsx'
import { HighScores } from '../components/HighScores.jsx'
import { HowToPlay } from '../components/HowToPlay.jsx'
import { InstallHelp } from '../components/InstallHelp.jsx'
import { MainMenu } from '../components/MainMenu.jsx'
import { LoadingRace } from '../components/LoadingRace.jsx'
import { MobileControls } from '../components/MobileControls.jsx'
import { PauseOverlay } from '../components/PauseOverlay.jsx'
import { SettingsPanel } from '../components/SettingsPanel.jsx'
import { UpdatePrompt } from '../components/UpdatePrompt.jsx'
import { INSTALL_METHOD } from '../pwa/installPrompt.js'
import { canShowPwaNotice } from '../pwa/updatePolicy.js'
import { GAME_EVENT, GAME_STATE } from '../game/engine/GameEngine.js'
import { RENDERER_STATUS } from '../game/render/rendererStatus.js'
import { useAccount } from '../hooks/useAccount.js'
import { useGameEngine } from '../hooks/useGameEngine.js'
import { useInstallPrompt } from '../hooks/useInstallPrompt.js'
import { useRacer } from '../hooks/useRacer.js'
import { useIsTouchDevice, usePrefersReducedMotion } from '../hooks/useMediaQuery.js'
import { useSettings } from '../hooks/useSettings.js'
import { api } from '../services/api.js'
import { AudioService } from '../services/audio.js'
import { loadProgress, recordRun } from '../services/localProgress.js'
import { submitRun } from '../services/scoreSync.js'

const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'

const PANEL = {
  garage: 'garage',
  howToPlay: 'howToPlay',
  highScores: 'highScores',
  settings: 'settings',
  account: 'account',
  install: 'install',
}

export function GamePage({ onMultiplayer }) {
  const [audio] = useState(() => new AudioService())
  const [settings, setSetting] = useSettings()
  const [scores, setScores] = useState(() => {
    const { bestScore, topScores } = loadProgress()
    return { bestScore, topScores }
  })
  const [lastRun, setLastRun] = useState(null)
  // A menu panel opened from the start or pause screen. It remembers the
  // engine state it was opened in, so it disappears if the state changes
  // (e.g. the game is resumed with the keyboard).
  const [panel, setPanel] = useState(null)
  const [renderer, setRenderer] = useState(RENDERER_STATUS.loading)
  // Play was pressed before the 3D view was ready; start as soon as it is.
  const [startWhenReady, setStartWhenReady] = useState(false)
  const isTouch = useIsTouchDevice()
  const reducedMotion = usePrefersReducedMotion()
  const { method: installMethod, install } = useInstallPrompt()
  const account = useAccount(api)
  const { racer, chooseRacer } = useRacer({ api, account })
  // Counts runs so a slow score upload cannot update a later run's screen.
  const runCounter = useRef(0)

  // Posts a finished run to the global leaderboard when signed in.
  const postRun = async (result, runId) => {
    const session = account.session
    if (!account.isConfigured) return
    if (!session) {
      setLastRun((run) => (run?.id === runId ? { ...run, sync: { status: 'signedOut' } } : run))
      return
    }
    setLastRun((run) => (run?.id === runId ? { ...run, sync: { status: 'posting' } } : run))
    const sync = await submitRun(result, { api, session })
    setLastRun((run) => (run?.id === runId ? { ...run, sync } : run))
    account.sync()
  }

  const { engine, gameState, stateSerial, hud } = useGameEngine({
    reducedMotion,
    onEvent: (type) => {
      if (type === GAME_EVENT.crash) {
        audio.play('crash')
        if (settings.vibration && canVibrate) navigator.vibrate(150)
      } else if (type !== GAME_EVENT.gameOver) {
        audio.play(type)
      }
    },
    onGameOver: (result) => {
      const outcome = recordRun(result)
      setScores({ bestScore: outcome.bestScore, topScores: outcome.topScores })
      const id = ++runCounter.current
      setLastRun({ id, result, isNewBest: outcome.isNewBest, rank: outcome.rank, sync: null })
      audio.play(outcome.isNewBest ? 'newBest' : 'gameOver')
      postRun(result, id)
    },
  })

  useEffect(() => {
    engine.setRacer(racer.id)
  }, [engine, racer.id])

  // Keep the audio service in step with settings and the game state.
  useEffect(() => {
    audio.setSfxEnabled(settings.sound)
    audio.setMusicEnabled(settings.music)
  }, [audio, settings.sound, settings.music])

  useEffect(() => {
    if (gameState === GAME_STATE.running && settings.music) audio.startMusic()
    else audio.stopMusic()
  }, [audio, gameState, settings.music])

  // A tap or key skips the rest of the crash. A tap must begin after the
  // crash, so letting go of a held button does not count, and acts on the
  // click: acting sooner would let that click press a button of the
  // game-over screen that has just appeared under the finger.
  useEffect(() => {
    if (gameState !== GAME_STATE.crashing) return undefined
    let tapped = false
    const onPointerDown = () => (tapped = engine.canSkipCrash)
    const onClick = () => tapped && engine.skipCrash()
    const onKeyDown = (event) => {
      const gameKey = event.key.length === 1 || /^(Enter|Escape|Arrow)/.test(event.key)
      if (!gameKey || event.repeat || event.ctrlKey || event.metaKey || event.altKey || !engine.canSkipCrash) return
      // Otherwise Enter would also press the button that gets the focus.
      event.preventDefault()
      engine.skipCrash()
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('click', onClick, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('click', onClick, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [engine, gameState])

  // Browsers only allow audio after a user gesture: unlock on the first one.
  useEffect(() => {
    const unlock = () => audio.unlock()
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
      audio.stopMusic()
    }
  }, [audio])

  const openPanel = (name) => {
    audio.play('select')
    setPanel({ name, serial: stateSerial })
  }
  const closePanel = () => {
    audio.play('select')
    setPanel(null)
  }
  const activePanel = panel && panel.serial === stateSerial ? panel.name : null

  const start = () => {
    audio.unlock()
    setPanel(null)
    if (renderer === RENDERER_STATUS.loading) setStartWhenReady(true)
    else engine.start()
  }
  const onRendererStatus = (status) => {
    setRenderer(status)
    if (status === RENDERER_STATUS.loading || !startWhenReady) return
    setStartWhenReady(false)
    engine.start()
  }
  const resume = () => {
    audio.unlock()
    engine.resume()
  }
  const toMenu = () => {
    audio.play('select')
    engine.returnToMenu()
  }

  const onInstall = () => {
    if (installMethod === INSTALL_METHOD.iosShare) return openPanel(PANEL.install)
    audio.play('select')
    install()
  }

  const showHud = gameState !== GAME_STATE.ready
  // Touch controls show only during a run (paused and the crash included).
  const inRun = gameState === GAME_STATE.running || gameState === GAME_STATE.paused || gameState === GAME_STATE.crashing
  const settingsPanel = (
    <SettingsPanel settings={settings} onChange={setSetting} canVibrate={canVibrate} onBack={closePanel} />
  )

  let overlay = null
  if (startWhenReady) overlay = <LoadingRace />
  else if (gameState === GAME_STATE.ready) {
    if (activePanel === PANEL.garage)
      overlay = (
        <Garage
          selectedId={racer.id}
          onSelect={(id) => {
            chooseRacer(id)
            closePanel()
          }}
          onBack={closePanel}
        />
      )
    else if (activePanel === PANEL.howToPlay) overlay = (
        <HowToPlay isTouch={isTouch} multiplayer={Boolean(onMultiplayer)} onBack={closePanel} />
      )
    else if (activePanel === PANEL.highScores)
      overlay = <HighScores topScores={scores.topScores} api={api} session={account.session} onBack={closePanel} />
    else if (activePanel === PANEL.account) overlay = <AccountPanel account={account} onBack={closePanel} />
    else if (activePanel === PANEL.settings) overlay = settingsPanel
    else if (activePanel === PANEL.install) overlay = <InstallHelp onBack={closePanel} />
    else
      overlay = (
        <MainMenu
          bestScore={scores.bestScore}
          racer={racer}
          onStart={start}
          onMultiplayer={
            onMultiplayer &&
            (() => {
              audio.play('select')
              onMultiplayer()
            })
          }
          onGarage={() => openPanel(PANEL.garage)}
          onHowToPlay={() => openPanel(PANEL.howToPlay)}
          onHighScores={() => openPanel(PANEL.highScores)}
          onSettings={() => openPanel(PANEL.settings)}
          onAccount={account.isConfigured ? () => openPanel(PANEL.account) : undefined}
          onInstall={installMethod ? onInstall : undefined}
          username={account.user?.username}
        />
      )
  } else if (gameState === GAME_STATE.paused) {
    overlay =
      activePanel === PANEL.settings ? (
        settingsPanel
      ) : (
        <PauseOverlay
          onResume={resume}
          onRestart={start}
          onSettings={() => openPanel(PANEL.settings)}
          onQuit={toMenu}
          settings={settings}
          onChange={setSetting}
        />
      )
  } else if (gameState === GAME_STATE.gameOver && lastRun) {
    overlay = (
      <GameOver
        result={lastRun.result}
        bestScore={scores.bestScore}
        isNewBest={lastRun.isNewBest}
        rank={lastRun.rank}
        sync={lastRun.sync}
        onRestart={start}
        onMenu={toMenu}
      />
    )
  }

  return (
    <main
      className="game-layout"
      // Touch controls' space, portrait: for the whole run, pause included.
      data-strip={inRun ? '' : undefined}
      data-touch={isTouch ? '' : undefined}
    >
      <GameCanvas engine={engine} view="classic" onRendererStatus={onRendererStatus}>
        {showHud && (
          <GameHUD
            score={hud.score}
            best={scores.bestScore}
            speed={hud.speed}
            carsPassed={hud.carsPassed}
            multiplier={hud.multiplier ?? 1}
            showPause={gameState === GAME_STATE.running}
            onPause={() => engine.pause()}
          />
        )}
        {overlay && (
          // The notice sits below the overlay rather than on top of it, so
          // it can never cover the overlay's buttons on short screens.
          <div className="absolute inset-0 flex flex-col">
            <div className="relative min-h-0 flex-1">{overlay}</div>
            {/* Hidden while a menu panel is open, which needs the full height. */}
            <UpdatePrompt visible={canShowPwaNotice(gameState) && !activePanel} />
          </div>
        )}
      </GameCanvas>
      {isTouch && <MobileControls input={engine.input} active={inRun && !activePanel} />}
    </main>
  )
}
