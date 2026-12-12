import { BackIcon } from './icons.jsx'

/**
 * Full-frame panel used by the menu screens (Garage, How to Play, High
 * Scores, Settings, Account). The back arrow (top-left) or Escape returns
 * to the previous screen.
 */
export function MenuPanel({ title, titleId, onBack, focusBack = false, children }) {
  const onKeyDown = (event) => {
    if (event.key !== 'Escape') return
    // Handled here, so the game's pause key handler must not also act on it.
    event.preventDefault()
    event.stopPropagation()
    onBack()
  }

  return (
    <section
      aria-labelledby={titleId}
      onKeyDown={onKeyDown}
      className="overlay-panel absolute inset-0 flex flex-col gap-3 overflow-y-auto bg-page/92 p-3 text-white motion-safe:animate-panel-in"
    >
      <header className="grid grid-cols-[3rem_1fr_3rem] items-center gap-2">
        <button type="button" autoFocus={focusBack} onClick={onBack} aria-label="Back" className="icon-button">
          <BackIcon />
        </button>
        <h2 id={titleId} className="screen-title text-center text-[clamp(1.1rem,8cqw,1.6rem)] leading-none">
          {title}
        </h2>
      </header>
      <div className="flex-1 text-[clamp(12px,5cqw,15px)] leading-relaxed">{children}</div>
    </section>
  )
}
