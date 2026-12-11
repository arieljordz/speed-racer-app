export function PauseOverlay({ onResume }) {
  return (
    <section
      aria-labelledby="pause-title"
      className="absolute inset-0 flex flex-col items-center justify-center gap-6 bg-black/70 p-4 font-mono text-white uppercase"
    >
      <h2 id="pause-title" className="text-2xl font-bold tracking-widest">
        Paused
      </h2>
      <button type="button" autoFocus onClick={onResume} className="menu-button">
        Resume
      </button>
    </section>
  )
}
