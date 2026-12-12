import { SCORE, SPEED_CONTROL } from '../game/config/gameConfig.js'
import { PauseIcon } from './icons.jsx'
import { MenuPanel } from './MenuPanel.jsx'

export function HowToPlay({ isTouch, speedControls = true, multiplayer = false, onBack }) {
  return (
    <MenuPanel title="How to play" titleId="how-to-play-title" onBack={onBack} focusBack>
      <div className="flex flex-col gap-3">
        <p>Weave through traffic for as long as you can. One crash ends the run, and the road keeps getting faster.</p>

        <div className="panel-card">
          <h3 className="mb-1.5 font-display text-sm tracking-wide text-primary uppercase">Controls</h3>
          <ul className="flex flex-col gap-1">
            {isTouch ? (
              <>
                <li>
                  <Key>◀</Key> <Key>▶</Key> tap to change lane
                </li>
                <li>Hold a button to keep moving</li>
                {speedControls && (
                  <li>
                    Hold <Key>GAS</Key> to speed up, <Key>BRAKE</Key> to slow down
                  </li>
                )}
                <li>
                  <Key>
                    <PauseIcon className="inline size-3.5 align-[-2px]" />
                    <span className="sr-only">Pause</span>
                  </Key>{' '}
                  pauses the game
                </li>
              </>
            ) : (
              <>
                <li>
                  <Key>←</Key> <Key>→</Key> or <Key>A</Key> <Key>D</Key> change lane
                </li>
                <li>Hold a key to keep moving</li>
                {speedControls && (
                  <li>
                    Hold <Key>↑</Key> or <Key>W</Key> to speed up, <Key>↓</Key> or <Key>S</Key> to slow down
                  </li>
                )}
                <li>
                  <Key>Space</Key> or <Key>Esc</Key> pause
                </li>
              </>
            )}
          </ul>
        </div>

        <div className="panel-card">
          <h3 className="mb-1.5 font-display text-sm tracking-wide text-primary uppercase">Scoring</h3>
          <ul className="flex flex-col gap-1">
            <li>1 point for every meter</li>
            {speedControls && (
              <li>
                Faster earns more: up to x{SPEED_CONTROL.maxMultiplier} per meter at full speed, x
                {SPEED_CONTROL.minMultiplier} while braking
              </li>
            )}
            <li>+{SCORE.passBonus} for every car you pass</li>
          </ul>
        </div>

        {multiplayer && (
          <div className="panel-card">
            <h3 className="mb-1.5 font-display text-sm tracking-wide text-primary uppercase">Multiplayer</h3>
            <ul className="flex flex-col gap-1">
              <li>First to the finish line wins. A crash stalls you, it does not end your race.</li>
              <li>Racers start one per lane and can bump each other: both cars slow down.</li>
              <li>Change lanes into a rival and you bounce back to your lane.</li>
              <li>After a crash or bump your car blinks: nothing can hit it for 2 seconds.</li>
            </ul>
          </div>
        )}

        <p className="text-muted">Tip: there is always at least one open lane. Look ahead, not at your car.</p>
      </div>
    </MenuPanel>
  )
}

function Key({ children }) {
  return (
    <kbd className="inline-block min-w-7 rounded-md border-2 border-b-4 border-ink bg-panel-raised px-1.5 text-center font-sans text-sm font-bold">
      {children}
    </kbd>
  )
}
