import { SPEED_CONTROL } from '../game/config/gameConfig.js'
import { PauseIcon } from './icons.jsx'

/**
 * In-run HUD: score and best top-left, pause top-right, and a speedometer
 * in the bottom-left corner, below the player's car, so the road ahead
 * stays clear. Values arrive throttled from the engine, never per frame.
 */
export function GameHUD({ score, best, speed, multiplier, carsPassed = 0, onPause, showPause }) {
  // A new best only counts once there was a best to beat.
  const isNewBest = best > 0 && score > best
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2 leading-none whitespace-nowrap text-white select-none">
      <div className="flex items-start justify-between gap-2">
        <div
          className={`hud-chip flex flex-col gap-1 px-2.5 py-1.5 ${isNewBest ? 'border-primary' : ''}`}
          role="group"
          aria-label="Score"
        >
          <span className="text-[clamp(8px,4cqw,12px)] font-bold tracking-wider text-muted uppercase">Score</span>
          {/* Re-keyed on each car passed, so the number bumps with the +10. */}
          <span
            key={carsPassed}
            data-testid="hud-score"
            className="origin-left font-display text-[clamp(16px,11cqw,34px)] text-primary tabular-nums motion-safe:animate-bump"
          >
            {score}
          </span>
          {isNewBest ? (
            <span
              key="new-best"
              className="origin-left text-[clamp(8px,4cqw,12px)] font-bold tracking-wider text-primary uppercase motion-safe:animate-bump"
            >
              New best!
            </span>
          ) : (
            <span className="text-[clamp(8px,4cqw,12px)] font-bold tracking-wider text-muted uppercase">
              Best <span className="text-white tabular-nums">{Math.max(best, score)}</span>
            </span>
          )}
        </div>
        {showPause && (
          <button type="button" onClick={onPause} aria-label="Pause game" className="icon-button pointer-events-auto">
            <PauseIcon />
          </button>
        )}
      </div>

      <div className="flex items-end gap-1.5">
        <Speedometer speed={speed} />
        {multiplier !== undefined && <BonusBadge multiplier={multiplier} />}
      </div>
    </div>
  )
}

/** Speed readout with a fill bar; also used by the multiplayer race HUD. */
export function Speedometer({ speed }) {
  const fill = Math.min(1, speed / SPEED_CONTROL.maxBoostSpeed)
  return (
    <div className="hud-chip flex flex-col gap-1 px-2 py-1" role="group" aria-label="Speed">
      <span className="flex items-baseline gap-1">
        <span className="font-display text-[clamp(12px,7cqw,22px)] tabular-nums">{speed}</span>
        <span className="text-[clamp(7px,3.5cqw,11px)] font-bold text-muted">KM/H</span>
      </span>
      <span aria-hidden="true" className="h-1 w-full overflow-hidden rounded-full bg-ink">
        <span className="block h-full rounded-full bg-sky" style={{ width: `${fill * 100}%` }} />
      </span>
    </div>
  )
}

function BonusBadge({ multiplier }) {
  const tone = multiplier > 1 ? 'bg-go text-ink' : multiplier < 1 ? 'bg-stop text-ink' : 'bg-panel/80 text-white'
  return (
    <span
      className={`rounded-xl border-2 border-ink/80 px-2 py-1.5 font-display text-[clamp(10px,5.5cqw,16px)] tabular-nums ${tone}`}
      aria-label={`Score multiplier x${multiplier.toFixed(1)}`}
    >
      x{multiplier.toFixed(1)}
    </span>
  )
}
