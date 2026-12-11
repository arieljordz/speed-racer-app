// Phase 1 start screen. Phase 3 expands this into the full main menu
// (How to Play, High Scores, Settings).
export function MainMenu({ onStart, isTouch, bestScore }) {
  return (
    <section
      aria-labelledby="main-menu-title"
      className="absolute inset-0 flex flex-col items-center justify-center gap-6 bg-black/70 p-4 text-center font-mono text-white uppercase"
    >
      <h1 id="main-menu-title" className="text-2xl leading-tight font-bold tracking-widest text-yellow-300 [text-shadow:2px_2px_0_#b4232a] sm:text-3xl">
        Retro
        <br />
        Racing
      </h1>
      <button
        type="button"
        autoFocus
        onClick={onStart}
        className="menu-button motion-safe:animate-pulse"
      >
        Start
      </button>
      {bestScore > 0 && (
        <p className="text-sm tracking-widest">
          <span className="text-white/70">Best </span>
          <span className="font-bold text-yellow-300 tabular-nums">{bestScore}</span>
        </p>
      )}
      <p className="max-w-[14rem] text-xs leading-relaxed text-white/75 normal-case">
        {isTouch
          ? 'Tap or hold the arrow buttons to change lanes.'
          : 'Arrow keys or A / D to change lanes. Space or Esc to pause.'}
      </p>
    </section>
  )
}
