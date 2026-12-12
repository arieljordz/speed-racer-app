import { getRacer } from '../../game/config/racers.js'
import { formatRaceTime, ordinal } from './format.js'
import { useServerCountdown } from './useServerCountdown.js'

/**
 * In-race HUD: position, timer, progress to the finish, and the live
 * leaderboard from the server. Values arrive throttled (engine HUD at
 * 10 Hz, leaderboard at 4 Hz), never per frame.
 */
export function RaceHUD({ hud, standings, youId, connectionStatus, onLeave }) {
  const myStanding = standings.find((s) => s.id === youId)
  const place = hud.finished ? myStanding?.place : hud.place
  const progress = hud.total ? Math.min(1, hud.distance / hud.total) : 0
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-1 p-2 font-mono text-[clamp(9px,5cqw,13px)] leading-tight whitespace-nowrap text-white uppercase [text-shadow:1px_1px_0_#000]">
      <div className="flex items-start justify-between gap-2">
        <dl className="grid grid-cols-[auto_auto] gap-x-2 rounded bg-black/55 px-2 py-1">
          <dt className="text-white/70">Pos</dt>
          <dd className="text-right font-bold text-yellow-300 tabular-nums">
            {place ? `${ordinal(place)}/${hud.racers}` : '--'}
          </dd>
          <dt className="text-white/70">Time</dt>
          <dd className="text-right tabular-nums">{formatRaceTime(hud.finished ? hud.finishTime : hud.elapsed)}</dd>
          <dt className="text-white/70">Speed</dt>
          <dd className="text-right tabular-nums">{hud.speed} km/h</dd>
        </dl>
        <ol aria-label="Live standings" className="flex max-w-[45%] flex-col gap-px rounded bg-black/55 px-2 py-1">
          {standings.map((s) => (
            <li key={s.id} className={`flex gap-1 ${s.id === youId ? 'text-yellow-300' : ''} ${s.status === 'left' ? 'opacity-40' : ''}`}>
              <span className="tabular-nums">{s.place}.</span>
              <span aria-hidden="true" className="mt-[0.2em] inline-block size-[0.7em] shrink-0 rounded-sm" style={{ background: getRacer(s.racerId).colors.body }} />
              <span className="truncate normal-case">{s.name}</span>
              {s.status === 'finished' && <span aria-label="finished">🏁</span>}
            </li>
          ))}
        </ol>
      </div>
      <div
        role="progressbar"
        aria-label="Distance to finish"
        aria-valuemin={0}
        aria-valuemax={hud.total}
        aria-valuenow={hud.distance}
        className="h-1.5 overflow-hidden rounded bg-black/55"
      >
        <div className="h-full bg-yellow-300" style={{ width: `${progress * 100}%` }} />
      </div>
      <div className="flex items-center justify-between">
        <span className="tabular-nums text-white/80">
          {hud.distance}/{hud.total} m
        </span>
        {connectionStatus !== 'connected' && (
          <span role="status" className="rounded bg-red-600/80 px-1.5 motion-safe:animate-pulse">
            Reconnecting…
          </span>
        )}
        <button
          type="button"
          onClick={onLeave}
          aria-label="Leave race"
          className="pointer-events-auto grid size-10 place-items-center rounded bg-black/55 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-300"
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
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
        className="font-mono text-[clamp(2.5rem,30cqw,5rem)] font-bold text-yellow-300 [text-shadow:4px_4px_0_#b4232a] motion-safe:animate-[countdown-pop_450ms_ease-out]"
      >
        {text}
      </p>
    </div>
  )
}
