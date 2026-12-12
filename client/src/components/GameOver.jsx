import { useCountUp } from '../hooks/useCountUp.js'
import { HomeIcon, RestartIcon } from './icons.jsx'

const SYNC_MESSAGES = {
  posting: 'Posting score…',
  queued: "Can't reach the server: score will post later",
  signedOut: 'Sign in to post scores globally',
}

function syncMessage(sync) {
  if (!sync) return null
  if (sync.status === 'posted') return sync.rank ? `Global rank #${sync.rank}` : 'Score posted'
  if (sync.status === 'rejected') return `Not posted: ${sync.message}`
  if (sync.status === 'queued' && sync.unauthorized) return 'Sign in again to post this score'
  return SYNC_MESSAGES[sync.status] ?? null
}

/**
 * End of a run: the score is the hero (it counts up), with a ribbon for a
 * new best, the run's stats as chips, and Play again as the main action.
 */
export function GameOver({ result, bestScore, isNewBest, rank, sync, onRestart, onMenu }) {
  const onlineMessage = syncMessage(sync)
  const scoreRef = useCountUp(result.score)
  return (
    <section
      aria-labelledby="game-over-title"
      className="overlay-panel overlay-backdrop absolute inset-0 flex flex-col items-center justify-center-safe gap-3 overflow-y-auto p-4 text-center text-white motion-safe:animate-panel-in"
    >
      <h2 id="game-over-title" className="screen-title text-[clamp(1.4rem,11cqw,2.25rem)] leading-none text-stop">
        Game Over
      </h2>

      <div className="panel-card flex min-w-48 flex-col items-center gap-1 px-6 pt-2 pb-3">
        <span className="text-xs font-bold tracking-wider text-muted uppercase">Score</span>
        {/* Counts up visually; screen readers get the final value at once. */}
        <span ref={scoreRef} aria-hidden="true" className="font-display text-[clamp(2.25rem,20cqw,3.75rem)] leading-none text-primary tabular-nums" />
        <span className="sr-only">{result.score}</span>
        {isNewBest ? (
          <p
            role="status"
            className="mt-1 -rotate-2 rounded-lg border-2 border-ink bg-primary px-3 py-1 font-display text-sm text-ink motion-safe:animate-ribbon"
          >
            New best!
          </p>
        ) : (
          rank && (
            <p role="status" className="mt-1 text-sm font-bold text-primary">
              #{rank} on your high scores
            </p>
          )
        )}
      </div>

      <dl className="grid grid-cols-3 gap-2">
        <Stat label="Distance" value={`${result.distance} m`} />
        <Stat label="Cars passed" value={result.carsPassed} />
        <Stat label="Best" value={bestScore} />
      </dl>

      {onlineMessage && (
        <p className="max-w-full text-center text-xs font-medium text-sky" role="status" aria-live="polite">
          {onlineMessage}
        </p>
      )}

      <div className="flex items-stretch gap-2">
        <button type="button" autoFocus onClick={onRestart} className="menu-button min-h-14">
          <RestartIcon />
          Play again
        </button>
        <button type="button" onClick={onMenu} aria-label="Main menu" className="icon-button size-14">
          <HomeIcon />
        </button>
      </div>
    </section>
  )
}

function Stat({ label, value }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1 rounded-xl border-2 border-ink bg-panel px-2 py-1.5">
      <dt className="text-[10px] leading-tight font-bold tracking-wide text-muted uppercase">{label}</dt>
      <dd className="font-display text-sm leading-none tabular-nums">{value}</dd>
    </div>
  )
}
