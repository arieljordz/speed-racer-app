import { useCallback, useEffect, useRef, useState } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog.jsx'
import { GameCanvas } from '../components/GameCanvas.jsx'
import { Garage } from '../components/Garage.jsx'
import { MobileControls } from '../components/MobileControls.jsx'
import { Lobby } from '../components/multiplayer/Lobby.jsx'
import { Matchmaking } from '../components/multiplayer/Matchmaking.jsx'
import { MultiplayerMenu } from '../components/multiplayer/MultiplayerMenu.jsx'
import { RaceCountdown, RaceHUD } from '../components/multiplayer/RaceHUD.jsx'
import { RaceResults } from '../components/multiplayer/RaceResults.jsx'
import { MP_EVENT, MultiplayerEngine } from '../game/multiplayer/MultiplayerEngine.js'
import { useIsTouchDevice, usePrefersReducedMotion } from '../hooks/useMediaQuery.js'
import { useAccount } from '../hooks/useAccount.js'
import { useMultiplayer } from '../hooks/useMultiplayer.js'
import { useRacer } from '../hooks/useRacer.js'
import { useSettings } from '../hooks/useSettings.js'
import { api } from '../services/api.js'
import { AudioService } from '../services/audio.js'
import { MultiplayerClient, loadIdentity } from '../services/multiplayerClient.js'

const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
const EMPTY_HUD = { distance: 0, total: 0, speed: 0, elapsed: 0, crashes: 0, finished: false, finishTime: null, place: null, racers: 0 }

/**
 * Online multiplayer: menu, lobby, matchmaking, race and results. The race
 * itself is drawn by MultiplayerEngine on the same canvas component as
 * Classic mode, with the same controls.
 */
export function MultiplayerPage({ apiUrl, initialCode, onExit }) {
  const account = useAccount(api)
  const { racer, chooseRacer } = useRacer({ api, account })
  const [client] = useState(
    () =>
      new MultiplayerClient({
        url: apiUrl,
        identity: loadIdentity(),
        authToken: account.session?.token,
        racerId: racer.id,
      }),
  )
  const [engine] = useState(
    () =>
      new MultiplayerEngine({
        serverNow: () => client.serverNow(),
        sendInput: (input) => client.send('player_input', input),
        sendPedal: (pedal) => client.send('player_pedal', pedal),
      }),
  )
  const serverNow = useCallback(() => client.serverNow(), [client])
  const setDialArea = useCallback((area) => engine.setDialArea(area), [engine])
  const [audio] = useState(() => new AudioService())
  const [settings] = useSettings()
  const [hud, setHud] = useState(EMPTY_HUD)
  const [garageOpen, setGarageOpen] = useState(false)
  // Race whose "leave?" dialog is open. Tied to the race, so the dialog
  // goes away by itself when that race ends or another one starts.
  const [confirmLeaveFor, setConfirmLeaveFor] = useState(null)
  const isTouch = useIsTouchDevice()
  const reducedMotion = usePrefersReducedMotion()
  const mp = useMultiplayer({ client, engine })

  useEffect(() => {
    engine.setReducedMotion(reducedMotion)
  }, [engine, reducedMotion])

  useEffect(() => {
    audio.setSfxEnabled(settings.sound)
    audio.setMusicEnabled(settings.music)
  }, [audio, settings.sound, settings.music])

  useEffect(() => {
    engine.setHandlers({
      onHud: setHud,
      onEvent: (type) => {
        if (type === MP_EVENT.crash) {
          audio.play('crash')
          if (settings.vibration && canVibrate) navigator.vibrate(150)
        } else if (type === MP_EVENT.bump) {
          audio.play('bump')
          if (settings.vibration && canVibrate) navigator.vibrate(60)
        } else if (type === MP_EVENT.finish) {
          audio.play('newBest')
        } else {
          audio.play(type)
        }
      },
    })
  }, [engine, audio, settings.vibration])

  // Keyboard and audio unlock, cleaned up on leaving the page.
  useEffect(() => {
    const detach = engine.input.attachKeyboard(window)
    const unlock = () => audio.unlock()
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      detach()
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
      audio.stopMusic()
      engine.destroy()
    }
  }, [engine, audio])

  const racing = Boolean(mp.race)

  // A race was found: get the player's attention, once per accept phase.
  const acceptDeadline = mp.matchFound?.deadline ?? null
  // Read through a ref: changing the setting must not ring again.
  const vibrationRef = useRef(settings.vibration)
  useEffect(() => {
    vibrationRef.current = settings.vibration
  }, [settings.vibration])
  useEffect(() => {
    if (acceptDeadline === null) return
    audio.play('matchFound')
    if (vibrationRef.current && canVibrate) navigator.vibrate([120, 80, 120])
  }, [acceptDeadline, audio])
  useEffect(() => {
    if (mp.race?.status === 'racing' && settings.music) audio.startMusic()
    else audio.stopMusic()
  }, [audio, mp.race?.status, settings.music])

  // Keep the server's copy of our car choice current.
  const pickRacer = (id) => {
    chooseRacer(id)
    setGarageOpen(false)
    mp.selectCar(id)
  }

  const exit = async () => {
    if (mp.room) await mp.leaveRoom()
    onExit()
  }

  // The race keeps running behind the dialog: multiplayer cannot pause.
  const leaveRace = () => setConfirmLeaveFor(mp.race?.raceId ?? null)
  const confirmLeave = () => {
    setConfirmLeaveFor(null)
    mp.leaveRoom()
  }
  const leaveDialogOpen = racing && confirmLeaveFor !== null && confirmLeaveFor === mp.race?.raceId

  let overlay = null
  if (mp.results) {
    overlay = (
      <RaceResults
        results={mp.results}
        youId={mp.you?.id}
        onRaceAgain={() => (mp.results.roomClosed ? (mp.closeResults(), mp.findMatch(racer.id)) : mp.rematch())}
        onLobby={mp.closeResults}
        onMenu={async () => {
          mp.closeResults()
          if (mp.room) await mp.leaveRoom()
        }}
      />
    )
  } else if (racing) {
    overlay = null
  } else if (garageOpen) {
    overlay = <Garage selectedId={racer.id} onSelect={pickRacer} onBack={() => setGarageOpen(false)} />
  } else if (mp.room?.isPublic) {
    overlay = <Matchmaking mp={mp} serverNow={serverNow} />
  } else if (mp.room) {
    overlay = <Lobby mp={mp} onGarage={() => setGarageOpen(true)} />
  } else {
    overlay = (
      <MultiplayerMenu
        mp={mp}
        racer={racer}
        signedInName={account.user?.username}
        initialCode={initialCode}
        onBack={exit}
      />
    )
  }

  return (
    <main
      className="game-layout"
      data-touch={isTouch ? '' : undefined}
      // Touch controls' space, portrait: from the countdown until results,
      // so the road does not jump while you watch others finish.
      data-strip={racing ? '' : undefined}
    >
      <GameCanvas engine={engine} view="race">
        {racing && (
          <>
            <RaceHUD
              hud={hud}
              standings={mp.standings}
              youId={mp.you?.id}
              connectionStatus={mp.connection.status}
              onLeave={leaveRace}
              onDialArea={setDialArea}
            />
            <RaceCountdown startAt={mp.race.startAt} serverNow={serverNow} />
          </>
        )}
        {leaveDialogOpen && (
          <ConfirmDialog
            title="Leave the race?"
            message="The race goes on without you, and you will be ranked last."
            cancelLabel="Keep racing"
            confirmLabel="Leave"
            danger
            onCancel={() => setConfirmLeaveFor(null)}
            onConfirm={confirmLeave}
          />
        )}
        {overlay}
        <ul aria-live="polite" className="pointer-events-none absolute inset-x-2 top-[38%] flex flex-col items-center gap-1 text-xs">
          {mp.notices.map((n) => (
            <li
              key={n.id}
              className={`max-w-full truncate rounded-lg border-2 border-ink px-2 py-1 font-bold ${n.tone === 'error' ? 'bg-stop text-ink' : 'bg-panel/90 text-white'}`}
            >
              {n.text}
            </li>
          ))}
        </ul>
      </GameCanvas>
      {isTouch && <MobileControls input={engine.input} active={racing && !hud.finished && !mp.results} />}
    </main>
  )
}
