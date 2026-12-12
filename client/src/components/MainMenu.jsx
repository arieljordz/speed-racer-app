// On short screens (landscape phones) the secondary buttons sit in two
// columns so the whole menu fits; they keep their full touch height.
const SECONDARY = 'menu-button-secondary [@media(max-height:420px)]:min-w-0 [@media(max-height:420px)]:px-1 [@media(max-height:420px)]:text-xs [@media(max-height:420px)]:tracking-normal'

export function MainMenu({ bestScore, racer, onStart, onMultiplayer, onGarage, onHowToPlay, onHighScores, onSettings, onAccount, username }) {
  return (
    <section
      aria-labelledby="main-menu-title"
      className="overlay-panel absolute inset-0 flex flex-col items-center justify-center-safe overflow-y-auto gap-3 bg-black/70 [@media(max-height:420px)]:gap-1.5 p-3 text-center font-mono text-white uppercase"
    >
      <h1
        id="main-menu-title"
        className="text-[clamp(1.25rem,13cqw,2rem)] leading-tight font-bold tracking-widest text-yellow-300 [text-shadow:2px_2px_0_#b4232a] [@media(max-height:420px)]:text-lg"
      >
        {/* Two lines normally; one line on short screens to make room. */}
        Retro <br className="[@media(max-height:420px)]:hidden" />
        Racing
      </h1>
      {/* One line, so the menu still fits on short landscape phones. */}
      {(bestScore > 0 || racer) && (
        <p className="flex flex-wrap justify-center gap-x-3 text-xs tracking-widest">
          {bestScore > 0 && (
            <span>
              <span className="text-white/70">Best </span>
              <span className="font-bold text-yellow-300 tabular-nums">{bestScore}</span>
            </span>
          )}
          {racer && (
            <span>
              <span className="text-white/70">Racing as </span>
              <span className="font-bold" style={{ color: racer.colors.body }}>
                {racer.name} #{racer.number}
              </span>
            </span>
          )}
        </p>
      )}
      {/* Tighter spacing on short (landscape phone) screens keeps every button visible. */}
      <nav
        aria-label="Main menu"
        className="flex flex-col items-stretch gap-2 [@media(max-height:420px)]:grid [@media(max-height:420px)]:grid-cols-2 [@media(max-height:420px)]:gap-1"
      >
        <button type="button" autoFocus onClick={onStart} className="menu-button motion-safe:animate-pulse [@media(max-height:420px)]:col-span-2">
          Start
        </button>
        {onMultiplayer && (
          <button type="button" onClick={onMultiplayer} className={SECONDARY}>
            Multiplayer
          </button>
        )}
        <button type="button" onClick={onGarage} className={SECONDARY}>
          Garage
        </button>
        <button type="button" onClick={onHowToPlay} className={SECONDARY}>
          How to play
        </button>
        <button type="button" onClick={onHighScores} className={SECONDARY}>
          High scores
        </button>
        <button type="button" onClick={onSettings} className={SECONDARY}>
          Settings
        </button>
        {onAccount && (
          <button type="button" onClick={onAccount} className={SECONDARY}>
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
