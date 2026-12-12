import { MenuPanel } from './MenuPanel.jsx'

export function SettingsPanel({ settings, onChange, canVibrate, onBack }) {
  return (
    <MenuPanel title="Settings" titleId="settings-title" onBack={onBack}>
      <ul className="flex flex-col gap-2.5">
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
      className="panel-card flex min-h-14 w-full items-center justify-between gap-3 px-3 py-2 text-left font-bold hover:bg-panel-raised focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white"
    >
      <span>{label}</span>
      <Switch checked={checked} />
    </button>
  )
}

/** The visual on/off track; the button around it is the real switch. */
function Switch({ checked }) {
  return (
    <span
      aria-hidden="true"
      className={`relative flex h-8 w-14 shrink-0 items-center rounded-full border-[3px] border-ink transition-colors motion-reduce:transition-none ${checked ? 'bg-go' : 'bg-ink/60'}`}
    >
      <span
        className={`absolute size-5 rounded-full border-2 border-ink bg-white transition-[left] motion-reduce:transition-none ${checked ? 'left-[calc(100%-1.4rem)]' : 'left-0.5'}`}
      />
    </span>
  )
}
