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

export function GameOver({ result, bestScore, isNewBest, rank, sync, onRestart, onMenu }) {
  const onlineMessage = syncMessage(sync)
  return (
    <section
      aria-labelledby="game-over-title"
      className="overlay-panel absolute inset-0 flex flex-col items-center justify-center-safe overflow-y-auto gap-4 bg-black/75 p-4 font-mono text-white uppercase"
    >
      <h2 id="game-over-title" className="text-2xl font-bold tracking-widest text-red-400 [text-shadow:2px_2px_0_#000]">
        Game Over
      </h2>

      {isNewBest ? (
        <p className="rounded bg-yellow-300 px-3 py-1 text-sm font-bold tracking-widest text-black motion-safe:animate-pulse" role="status">
          New best!
        </p>
      ) : (
        rank && (
          <p className="text-sm tracking-widest text-yellow-300" role="status">
            #{rank} on your high scores
          </p>
        )
      )}

      <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-sm">
        <dt className="text-white/70">Score</dt>
        <dd className="text-right text-lg font-bold text-yellow-300 tabular-nums">{result.score}</dd>
        <dt className="text-white/70">Distance</dt>
        <dd className="text-right tabular-nums">{result.distance} m</dd>
        <dt className="text-white/70">Cars passed</dt>
        <dd className="text-right tabular-nums">{result.carsPassed}</dd>
        <dt className="text-white/70">Best</dt>
        <dd className="text-right tabular-nums">{bestScore}</dd>
      </dl>

      {onlineMessage && (
        <p className="max-w-full text-center text-xs tracking-wider text-sky-300 normal-case" role="status" aria-live="polite">
          {onlineMessage}
        </p>
      )}

      <div className="flex flex-col items-stretch gap-2">
        <button type="button" autoFocus onClick={onRestart} className="menu-button">
          Restart
        </button>
        <button type="button" onClick={onMenu} className="menu-button-secondary">
          Main menu
        </button>
      </div>
    </section>
  )
}
