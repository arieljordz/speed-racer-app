import { useLayoutEffect, useRef } from 'react'
import { WORLD } from '../../game/config/gameConfig.js'
import { getRacer } from '../../game/config/racers.js'
import { Speedometer } from '../GameHUD.jsx'
import { CloseIcon, FlagIcon } from '../icons.jsx'
import { formatRaceTime, ordinal } from './format.js'
import { useServerCountdown } from './useServerCountdown.js'

/**
 * In-race HUD: big position top-left, timer and leave top-right, a track
 * bar with a dot for each racer, and the speedometer bottom-left. Values
 * arrive throttled (engine HUD at 10 Hz, leaderboard at 4 Hz), never per
 * frame. Below 280px wide (small or landscape phones) the top row tightens so the
 * leave button still fits. `onDialArea` is told which corner of the game
 * the speedometer covers (world units), whenever that changes.
 */
export function RaceHUD({ hud, standings, youId, connectionStatus, onLeave, onDialArea }) {
  const myStanding = standings.find((s) => s.id === youId)
  const place = hud.finished ? myStanding?.place : hud.place
  const hudRef = useRef(null)
  const dialRef = useRef(null)

  useLayoutEffect(() => {
    if (!onDialArea) return undefined
    const measure = () => {
      // The HUD covers the game area exactly.
      const game = hudRef.current.getBoundingClientRect()
      const dial = dialRef.current.getBoundingClientRect()
      if (!game.width) return
      const scale = WORLD.width / game.width
      onDialArea({ right: (dial.right - game.left) * scale, top: (dial.top - game.top) * scale })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(hudRef.current)
    measure()
    return () => {
      observer.disconnect()
      onDialArea(null)
    }
  }, [onDialArea])

  return (
    <div ref={hudRef} className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2 pb-1.5 leading-none @max-[280px]:px-1 whitespace-nowrap text-white select-none">
      <div className="flex flex-col gap-2.5">
        <div className="flex items-start justify-between gap-2 @max-[280px]:gap-1">
          <div className="hud-chip flex items-baseline gap-1 px-2.5 py-2 @max-[280px]:gap-0.5 @max-[280px]:px-1.5" role="group" aria-label="Position">
            <span className="hud-number text-[clamp(18px,12cqw,36px)] text-primary @max-[280px]:text-[17px]">{place ? ordinal(place) : '--'}</span>
            <span className="font-display text-[clamp(10px,5.5cqw,16px)] text-muted">/{hud.racers}</span>
          </div>
          <div className="flex items-start gap-1.5 @max-[280px]:gap-1">
            <div className="hud-chip flex flex-col items-end gap-1 px-2 py-1.5 @max-[280px]:px-1" role="group" aria-label="Race time">
              <span className="text-[clamp(7px,3.5cqw,11px)] font-bold tracking-wider text-muted uppercase">Time</span>
              <span className="font-display text-[clamp(11px,6cqw,18px)] tabular-nums @max-[280px]:text-[10px]">
                {formatRaceTime(hud.finished ? hud.finishTime : hud.elapsed)}
              </span>
            </div>
            <button type="button" onClick={onLeave} aria-label="Leave race" className="hud-button pointer-events-auto">
              <CloseIcon />
            </button>
          </div>
        </div>
        <TrackBar hud={hud} standings={standings} youId={youId} />
        {connectionStatus !== 'connected' && (
          <span role="status" className="self-center rounded-lg border-2 border-ink bg-stop px-2 py-1 text-xs font-bold text-ink shadow-[inset_0_2px_0_rgb(255_255_255/0.5),0_3px_0_var(--color-ink)] motion-safe:animate-pulse">
            Reconnecting…
          </span>
        )}
      </div>
      <div ref={dialRef} className="flex w-fit items-end">
        <Speedometer speed={hud.speed} />
      </div>
    </div>
  )
}

/**
 * Progress to the finish with a dot per racer. Your own dot uses the local
 * HUD distance (smooth); rivals use the server's standings. Screen readers
 * get the standings as a list instead.
 */
function TrackBar({ hud, standings, youId }) {
  const total = hud.total || 1
  const position = (meters) => `${Math.min(1, Math.max(0, meters / total)) * 100}%`
  const rivals = standings.filter((s) => s.id !== youId && s.status !== 'left')
  return (
    <div className="flex items-center gap-1.5">
      <div
        role="progressbar"
        aria-label="Distance to finish"
        aria-valuemin={0}
        aria-valuemax={hud.total}
        aria-valuenow={hud.distance}
        aria-valuetext={`${hud.distance} of ${hud.total} meters`}
        className="hud-groove relative h-3.5 flex-1"
      >
        <div className="hud-groove-fill h-full" style={{ width: position(hud.distance) }} />
        {rivals.map((s) => (
          <span
            key={s.id}
            aria-hidden="true"
            className="hud-bead absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 border-2 border-ink"
            style={{ left: position(s.status === 'finished' ? total : s.distance), '--bead': getRacer(s.racerId).colors.body }}
          />
        ))}
        {/* Drawn last, and larger, so your own dot is always on top. */}
        <span
          aria-hidden="true"
          className="hud-bead absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 border-[3px] border-white"
          style={{ left: position(hud.distance) }}
        />
      </div>
      <FlagIcon className="size-4 shrink-0 text-white" />
      <ol aria-label="Live standings" className="sr-only">
        {standings.map((s) => (
          <li key={s.id}>
            {s.place}. {s.name}
            {s.id === youId && ' (you)'}
            {s.status === 'finished' && ', finished'}
            {s.status === 'left' && ', left'}
          </li>
        ))}
      </ol>
    </div>
  )
}

/** 3, 2, 1, GO! from the server's start time, the same for everyone. */
export function RaceCountdown({ startAt, serverNow }) {
  const seconds = useServerCountdown(startAt, serverNow)
  if (seconds === null || seconds < 0) return null
  const text = seconds > 0 ? String(seconds) : 'GO!'
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center">
      <p
        key={text}
        role="status"
        aria-live="assertive"
        className="screen-title text-[clamp(3rem,32cqw,6rem)] leading-none motion-safe:animate-[countdown-pop_450ms_ease-out]"
      >
        {text}
      </p>
    </div>
  )
}
