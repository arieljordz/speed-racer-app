import { GearIcon, HelpIcon, InstallIcon, PlayIcon, TrophyIcon, UserIcon, UsersIcon } from './icons.jsx'
import { RacerThumbnail } from './RacerThumbnail.jsx'

// The [@media(max-height:420px)] variants tighten the layout on short
// screens (landscape phones) so it fits without scrolling. Every button
// keeps its full 48px touch height.
/**
 * Title screen: one big Play button (with Install beside it when the game
 * can be installed), Multiplayer below it, the selected racer as a shortcut
 * to the Garage, and labelled icon tiles for the rest.
 */
export function MainMenu({ bestScore, racer, onStart, onMultiplayer, onGarage, onHowToPlay, onHighScores, onSettings, onAccount, onInstall, username }) {
  return (
    <section
      aria-labelledby="main-menu-title"
      className={`overlay-panel overlay-backdrop absolute inset-0 flex flex-col items-center justify-center-safe gap-3 overflow-y-auto p-3 text-center text-white motion-safe:animate-panel-in [@media(max-height:420px)]:gap-1.5 [@media(max-height:420px)]:p-2`}
    >
      <h1
        id="main-menu-title"
        className={`screen-title text-[clamp(1.5rem,14cqw,2.75rem)] leading-[1.05] [@media(max-height:420px)]:text-xl`}
      >
        {/* Two lines normally; one line on short screens to make room. */}
        Speed <br className={`[@media(max-height:420px)]:hidden`} />
        Racer
      </h1>

      {bestScore > 0 && (
        <p className="flex items-center gap-1.5 text-sm font-bold tracking-wider text-muted uppercase">
          <TrophyIcon className="size-4 text-primary" />
          Best <span className="font-display text-primary tabular-nums">{bestScore}</span>
        </p>
      )}

      <nav aria-label="Main menu" className="flex w-full max-w-64 flex-col items-stretch gap-2.5">
        {racer && (
          // The selected racer doubles as the way into the Garage.
          <button
            type="button"
            onClick={onGarage}
            aria-label="Garage"
            className="panel-card flex items-center gap-3 p-1.5 pr-3 text-left hover:bg-panel-raised focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <RacerThumbnail racer={racer} className="shrink-0 [@media(max-height:420px)]:hidden" />
            <span className="flex min-w-0 flex-col gap-1">
              <span className="text-xs font-bold tracking-wider text-muted uppercase">Racing as</span>
              <span className="flex items-center gap-1.5">
                {/* Body colour, so dark liveries never mean dark-on-navy text. */}
                <span
                  aria-hidden="true"
                  className="size-3 shrink-0 rounded-full border-2 border-ink"
                  style={{ background: racer.colors.body }}
                />
                <span className="truncate font-display text-base leading-none">
                  {racer.name} #{racer.number}
                </span>
              </span>
              <span className="text-xs font-bold tracking-wider text-sky uppercase">Garage ›</span>
            </span>
          </button>
        )}

        {/* Install shares Play's row: short screens have no room for another. */}
        <div className="flex gap-2">
          <button type="button" autoFocus onClick={onStart} className="menu-button min-h-14 min-w-0 flex-1 px-2 text-[clamp(1.125rem,12cqw,1.5rem)] @max-[240px]:[&>svg]:hidden">
            <PlayIcon />
            Play
          </button>
          {onInstall && (
            <div className="grid w-16 shrink-0 @max-[240px]:w-14">
              <MenuTile icon={<InstallIcon />} label="Install" onClick={onInstall} />
            </div>
          )}
        </div>

        {onMultiplayer && (
          <button type="button" onClick={onMultiplayer} className="menu-button-sky">
            <UsersIcon />
            Multiplayer
          </button>
        )}

        <div className="grid auto-cols-fr grid-flow-col gap-2 pt-1">
          <MenuTile icon={<TrophyIcon />} label="High scores" onClick={onHighScores} />
          <MenuTile icon={<GearIcon />} label="Settings" onClick={onSettings} />
          <MenuTile icon={<HelpIcon />} label="How to play" onClick={onHowToPlay} />
          {onAccount && <MenuTile icon={<UserIcon />} label={username ? 'Account' : 'Sign in'} onClick={onAccount} />}
        </div>
      </nav>

      {username && <p className="max-w-full truncate text-xs text-muted">Playing as {username}</p>}
    </section>
  )
}

/** Icon with a small label under it. The label is the accessible name. */
function MenuTile({ icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="btn h-auto min-w-0 flex-col gap-1 bg-panel-raised px-1 py-2 text-white hover:bg-panel-hover [&>svg]:size-6"
    >
      {icon}
      <span className="font-sans text-[clamp(9px,3.4cqw,11px)] leading-tight font-bold tracking-normal">{label}</span>
    </button>
  )
}
