import { MenuPanel } from './MenuPanel.jsx'

export function SettingsPanel({ settings, onChange, canVibrate, onBack }) {
  return (
    <MenuPanel title="Settings" titleId="settings-title" onBack={onBack}>
      <ul className="flex flex-col gap-2">
        <li>
          <Toggle label="Sound effects" checked={settings.sound} onChange={(v) => onChange('sound', v)} autoFocus />
        </li>
        <li>
          <Toggle label="Music" checked={settings.music} onChange={(v) => onChange('music', v)} />
        </li>
        <li>
          <Toggle
            label="Speed controls"
            checked={settings.speedControls}
            onChange={(v) => onChange('speedControls', v)}
          />
        </li>
        {canVibrate && (
          <li>
            <Toggle label="Vibration" checked={settings.vibration} onChange={(v) => onChange('vibration', v)} />
          </li>
        )}
      </ul>
    </MenuPanel>
  )
}

function Toggle({ label, checked, onChange, autoFocus = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      autoFocus={autoFocus}
      onClick={() => onChange(!checked)}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded border-2 border-white/20 bg-white/5 px-3 py-2 text-left uppercase hover:border-white/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-300"
    >
      <span>{label}</span>
      <span
        aria-hidden="true"
        className={`min-w-12 rounded px-2 py-0.5 text-center font-bold ${checked ? 'bg-yellow-300 text-black' : 'bg-white/15 text-white/70'}`}
      >
        {checked ? 'On' : 'Off'}
      </span>
    </button>
  )
}
