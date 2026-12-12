import { GearIcon, HomeIcon, MusicIcon, PlayIcon, RestartIcon, SoundIcon } from './icons.jsx'

/**
 * Paused: Resume is the big, focused action. Restart and Main menu sit
 * below it, plus quick sound/music toggles so muting never costs the run.
 */
export function PauseOverlay({ onResume, onRestart, onSettings, onQuit, settings, onChange }) {
  return (
    <section
      aria-labelledby="pause-title"
      className="overlay-panel overlay-backdrop absolute inset-0 flex flex-col items-center justify-center-safe gap-4 overflow-y-auto p-4 text-white motion-safe:animate-panel-in"
    >
      <h2 id="pause-title" className="screen-title text-[clamp(1.5rem,12cqw,2.5rem)] leading-none">
        Paused
      </h2>
      <div className="flex w-full max-w-60 flex-col items-stretch gap-2.5">
        <button type="button" autoFocus onClick={onResume} className="menu-button min-h-14 text-2xl">
          <PlayIcon />
          Resume
        </button>
        <button type="button" onClick={onRestart} className="menu-button-secondary">
          <RestartIcon />
          Restart
        </button>
        <button type="button" onClick={onQuit} className="menu-button-secondary">
          <HomeIcon />
          Main menu
        </button>
      </div>
      {settings && (
        <div className="flex gap-2">
          <QuickToggle label="Sound effects" checked={settings.sound} onChange={(v) => onChange('sound', v)}>
            <SoundIcon off={!settings.sound} />
          </QuickToggle>
          <QuickToggle label="Music" checked={settings.music} onChange={(v) => onChange('music', v)}>
            <MusicIcon off={!settings.music} />
          </QuickToggle>
          <button type="button" onClick={onSettings} aria-label="Settings" className="icon-button">
            <GearIcon />
          </button>
        </div>
      )}
    </section>
  )
}

function QuickToggle({ label, checked, onChange, children }) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`icon-button ${checked ? '' : 'bg-panel text-muted'}`}
    >
      {children}
    </button>
  )
}
