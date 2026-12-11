export function MainMenu({ bestScore, onStart, onHowToPlay, onHighScores, onSettings, onAccount, username }) {
  return (
    <section
      aria-labelledby="main-menu-title"
      className="overlay-panel absolute inset-0 flex flex-col items-center justify-center-safe overflow-y-auto gap-3 bg-black/70 p-3 text-center font-mono text-white uppercase"
    >
      <h1
        id="main-menu-title"
        className="text-[clamp(1.25rem,13cqw,2rem)] leading-tight font-bold tracking-widest text-yellow-300 [text-shadow:2px_2px_0_#b4232a]"
      >
        Retro
        <br />
        Racing
      </h1>
      {bestScore > 0 && (
        <p className="text-xs tracking-widest">
          <span className="text-white/70">Best </span>
          <span className="font-bold text-yellow-300 tabular-nums">{bestScore}</span>
        </p>
      )}
      <nav aria-label="Main menu" className="flex flex-col items-stretch gap-2">
        <button type="button" autoFocus onClick={onStart} className="menu-button motion-safe:animate-pulse">
          Start
        </button>
        <button type="button" onClick={onHowToPlay} className="menu-button-secondary">
          How to play
        </button>
        <button type="button" onClick={onHighScores} className="menu-button-secondary">
          High scores
        </button>
        <button type="button" onClick={onSettings} className="menu-button-secondary">
          Settings
        </button>
        {onAccount && (
          <button type="button" onClick={onAccount} className="menu-button-secondary">
            {username ? 'Account' : 'Sign in'}
          </button>
        )}
      </nav>
      {username && (
        <p className="max-w-full truncate text-xs tracking-widest text-white/60 normal-case">Playing as {username}</p>
      )}
    </section>
  )
}
