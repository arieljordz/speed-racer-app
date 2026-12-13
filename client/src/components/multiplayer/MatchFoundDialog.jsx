import { useEffect, useId, useRef } from 'react'
import { useServerTimeLeft } from './useServerCountdown.js'

/**
 * Public matchmaking found a full room: everyone must accept before the
 * race starts. Shows the time left, how many have accepted (not who), and
 * Accept / Decline. Accepting cannot be undone, but Decline stays
 * available. Escape does nothing, so a stray key never declines.
 */
export function MatchFoundDialog({ matchFound, serverNow, onAccept, onDecline }) {
  const id = useId()
  const panelRef = useRef(null)
  const acceptRef = useRef(null)
  const { deadline, acceptMs, accepted, needed, youAccepted } = matchFound
  const msLeft = useServerTimeLeft(deadline, serverNow) ?? 0
  const fraction = Math.min(1, Math.max(0, msLeft / acceptMs))
  const seconds = Math.max(0, Math.ceil(msLeft / 1000))

  useEffect(() => {
    acceptRef.current?.focus()
  }, [])

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if (event.key !== 'Tab') return
    const buttons = panelRef.current?.querySelectorAll('button')
    if (!buttons?.length) return
    const first = buttons[0]
    const last = buttons[buttons.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <div
      className="overlay-backdrop absolute inset-0 z-20 flex items-center justify-center p-4 normal-case motion-safe:animate-panel-in"
      onKeyDown={onKeyDown}
    >
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-message`}
        className="panel-card flex w-full max-w-64 flex-col items-stretch gap-3 text-center text-white"
      >
        <h2 id={`${id}-title`} className="screen-title text-[clamp(1.1rem,8cqw,1.6rem)] leading-tight uppercase">
          Race found!
        </h2>
        <p id={`${id}-message`} className="text-sm text-white/85">
          {youAccepted ? 'Waiting for the other racers to accept.' : 'Accept to join the race.'}
        </p>

        <div aria-hidden="true" className="h-3 overflow-hidden rounded-full border-2 border-ink bg-page">
          <div className="h-full bg-primary" style={{ width: `${fraction * 100}%` }} />
        </div>
        <p className="font-display text-xs tracking-widest">{seconds}s left</p>

        <ul aria-hidden="true" className="flex justify-center gap-2">
          {Array.from({ length: needed }, (_, i) => (
            <li
              key={i}
              data-accepted={i < accepted ? '' : undefined}
              className="size-6 rounded-full border-[3px] border-ink bg-panel-raised data-[accepted]:bg-go"
            />
          ))}
        </ul>
        <p role="status" aria-live="polite" className="text-xs tracking-widest uppercase">
          {accepted} of {needed} accepted
        </p>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            ref={acceptRef}
            // aria-disabled rather than disabled, so focus stays on it.
            aria-disabled={youAccepted ? 'true' : undefined}
            onClick={() => {
              if (!youAccepted) onAccept()
            }}
            className="menu-button aria-disabled:opacity-70"
          >
            {youAccepted ? 'Waiting for others…' : 'Accept'}
          </button>
          <button type="button" onClick={onDecline} className="menu-button-secondary">
            Decline
          </button>
        </div>
      </div>
    </div>
  )
}
