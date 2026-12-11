export function GameOver({ result, bestScore, isNewBest, onRestart, onMenu }) {
  return (
    <section
      aria-labelledby="game-over-title"
      className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-black/75 p-4 font-mono text-white uppercase"
    >
      <h2 id="game-over-title" className="text-2xl font-bold tracking-widest text-red-400 [text-shadow:2px_2px_0_#000]">
        Game Over
      </h2>

      {isNewBest && (
        <p className="rounded bg-yellow-300 px-3 py-1 text-sm font-bold tracking-widest text-black motion-safe:animate-pulse" role="status">
          New best!
        </p>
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

      <div className="flex flex-col items-center gap-3">
        <button type="button" autoFocus onClick={onRestart} className="menu-button">
          Restart
        </button>
        <button
          type="button"
          onClick={onMenu}
          className="min-h-11 px-4 text-sm tracking-widest text-white/80 underline-offset-4 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Main menu
        </button>
      </div>
    </section>
  )
}
