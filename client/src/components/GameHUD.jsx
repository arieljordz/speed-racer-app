import { SPEED_CONTROL } from '../game/config/gameConfig.js'
import { PauseIcon } from './icons.jsx'

const DIAL_ARC = 'M-40 0 A40 40 0 0 1 40 0'

/**
 * In-run HUD: score and best top-left, pause top-right, and a speedometer
 * in the bottom-left corner, below the player's car, so the road ahead
 * stays clear. Values arrive throttled from the engine, never per frame.
 */
export function GameHUD({ score, best, speed, multiplier, carsPassed = 0, onPause, showPause }) {
  // A new best only counts once there was a best to beat.
  const isNewBest = best > 0 && score > best
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2 pb-1.5 leading-none @max-[280px]:px-1 whitespace-nowrap text-white select-none">
      <div className="flex items-start justify-between gap-2">
        <div
          className={`hud-chip flex flex-col gap-1 px-2.5 py-2 ${isNewBest ? 'border-primary' : ''}`}
          role="group"
          aria-label="Score"
        >
          <span className="text-[clamp(8px,4cqw,12px)] font-bold tracking-wider text-muted uppercase">Score</span>
          {/* Re-keyed on each car passed, so the number pops with the +10. */}
          <span
            key={carsPassed}
            data-testid="hud-score"
            className="hud-number origin-left text-[clamp(16px,11cqw,34px)] text-primary motion-safe:animate-hud-pop"
          >
            {score}
          </span>
          {isNewBest ? (
            <span
              key="new-best"
              className="origin-left text-[clamp(8px,4cqw,12px)] font-bold tracking-wider text-primary uppercase motion-safe:animate-hud-pop"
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
          <button type="button" onClick={onPause} aria-label="Pause game" className="hud-button pointer-events-auto">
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

/**
 * Speed dial; also used by the multiplayer race HUD. It is wide and low
 * (an ellipse, not a half circle) to fit the gap below the player's car.
 */
export function Speedometer({ speed }) {
  const fill = Math.min(1, Math.max(0, speed / SPEED_CONTROL.maxBoostSpeed))
  return (
    <div
      className="hud-chip relative aspect-[100/43] w-[clamp(56px,26cqw,128px)] rounded-t-[50%_90%]"
      role="group"
      aria-label="Speed"
    >
      <svg aria-hidden="true" viewBox="0 0 100 43" className="absolute inset-0 size-full">
        {/* Origin at the needle's pivot; the squash makes the ellipse. */}
        <g transform="translate(50 41) scale(1 0.8)" fill="none">
          <path d={DIAL_ARC} className="stroke-ink" strokeWidth="11" />
          <path
            d={DIAL_ARC}
            pathLength="100"
            strokeDasharray="100"
            className="stroke-sky motion-safe:transition-[stroke-dashoffset] motion-safe:duration-150"
            strokeWidth="7"
            style={{ strokeDashoffset: 100 - fill * 100 }}
          />
          <g
            className="motion-safe:transition-transform motion-safe:duration-150"
            style={{ transform: `rotate(${fill * 180 - 90}deg)`, transformOrigin: '0 0' }}
          >
            <path d="M-4.5 -27 L0 -47 L4.5 -27 Z" className="fill-stop stroke-ink" strokeWidth="2" strokeLinejoin="round" />
          </g>
        </g>
      </svg>
      <span className="absolute inset-x-0 bottom-0.5 flex flex-col items-center">
        <span className="hud-number text-[clamp(12px,5.2cqw,24px)] [--extrude:var(--color-white-side)]">{speed}</span>
        <span className="text-[clamp(7px,2.6cqw,11px)] font-bold text-muted">KM/H</span>
      </span>
    </div>
  )
}

function BonusBadge({ multiplier }) {
  const level = multiplier > 1 ? 'bonus' : multiplier < 1 ? 'penalty' : 'normal'
  return (
    <span
      data-level={level}
      className="hud-badge px-2 py-1 font-display text-[clamp(10px,5.5cqw,16px)] tabular-nums"
      aria-label={`Score multiplier x${multiplier.toFixed(1)}`}
    >
      x{multiplier.toFixed(1)}
    </span>
  )
}
