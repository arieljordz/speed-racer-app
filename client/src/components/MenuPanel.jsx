/**
 * Full-frame panel used by the menu screens (How to Play, High Scores,
 * Settings). Escape or the Back button returns to the previous screen.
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
      className="overlay-panel absolute inset-0 flex flex-col gap-3 overflow-y-auto bg-black/85 p-3 font-mono text-white"
    >
      <h2 id={titleId} className="text-center text-lg font-bold tracking-widest text-yellow-300 uppercase">
        {title}
      </h2>
      <div className="flex-1 text-[clamp(10px,5.5cqw,14px)] leading-relaxed">{children}</div>
      <button type="button" autoFocus={focusBack} onClick={onBack} className="menu-button self-center">
        Back
      </button>
    </section>
  )
}
