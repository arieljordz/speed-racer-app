export function GameHUD({ score, best, speed, multiplier, onPause, showPause }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2 font-mono text-[clamp(9px,5.5cqw,14px)] leading-tight whitespace-nowrap text-white uppercase [text-shadow:1px_1px_0_#000]">
      <dl className="grid grid-cols-[auto_auto] gap-x-2 rounded bg-black/55 px-2 py-1">
        <dt className="text-white/70">Score</dt>
        <dd className="text-right font-bold text-yellow-300 tabular-nums">{score}</dd>
        <dt className="text-white/70">Best</dt>
        <dd className="text-right tabular-nums">{Math.max(best, score)}</dd>
        <dt className="text-white/70">Speed</dt>
        <dd className="text-right tabular-nums">{speed} km/h</dd>
        {multiplier !== undefined && (
          <>
            <dt className="text-white/70">Bonus</dt>
            <dd
              className={`text-right font-bold tabular-nums ${multiplier > 1 ? 'text-green-300' : multiplier < 1 ? 'text-red-300' : ''}`}
            >
              x{multiplier.toFixed(1)}
            </dd>
          </>
        )}
      </dl>
      {showPause && (
        <button
          type="button"
          onClick={onPause}
          aria-label="Pause game"
          className="pointer-events-auto grid size-10 place-items-center rounded bg-black/55 text-base text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-300"
        >
          <span aria-hidden="true">II</span>
        </button>
      )}
    </div>
  )
}
