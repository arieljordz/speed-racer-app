import { SCORE, SPEED_CONTROL } from '../game/config/gameConfig.js'
import { MenuPanel } from './MenuPanel.jsx'

export function HowToPlay({ isTouch, speedControls = true, onBack }) {
  return (
    <MenuPanel title="How to play" titleId="how-to-play-title" onBack={onBack} focusBack>
      <div className="flex flex-col gap-3">
        <p>Weave through traffic for as long as you can. One crash ends the run, and the road keeps getting faster.</p>

        <div>
          <h3 className="mb-1 font-bold text-yellow-300 uppercase">Controls</h3>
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
                  <Key>II</Key> pauses the game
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

        <div>
          <h3 className="mb-1 font-bold text-yellow-300 uppercase">Scoring</h3>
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

        <p className="text-white/70">Tip: there is always at least one open lane. Look ahead, not at your car.</p>
      </div>
    </MenuPanel>
  )
}

function Key({ children }) {
  return (
    <kbd className="inline-block min-w-6 rounded border border-white/40 bg-white/10 px-1 text-center font-mono">
      {children}
    </kbd>
  )
}
