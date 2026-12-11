export function PauseOverlay({ onResume, onSettings, onQuit }) {
  return (
    <section
      aria-labelledby="pause-title"
      className="overlay-panel absolute inset-0 flex flex-col items-center justify-center-safe overflow-y-auto gap-5 bg-black/70 p-4 font-mono text-white uppercase"
    >
      <h2 id="pause-title" className="text-2xl font-bold tracking-widest">
        Paused
      </h2>
      <div className="flex flex-col items-stretch gap-2">
        <button type="button" autoFocus onClick={onResume} className="menu-button">
          Resume
        </button>
        <button type="button" onClick={onSettings} className="menu-button-secondary">
          Settings
        </button>
        <button type="button" onClick={onQuit} className="menu-button-secondary">
          Quit run
        </button>
      </div>
    </section>
  )
}
