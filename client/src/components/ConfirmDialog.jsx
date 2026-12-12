import { useEffect, useId, useRef } from 'react'

/**
 * In-game confirmation, in place of the browser's confirm() popup: a
 * modal panel over the game area. The safe choice (Cancel) has focus, so
 * an accidental Enter or Space never confirms; Escape or a click on the
 * backdrop also cancels. Tab stays inside the dialog, and focus goes back
 * to whatever opened it when it closes.
 */
export function ConfirmDialog({ title, message, confirmLabel, cancelLabel = 'Cancel', danger = false, onConfirm, onCancel }) {
  const id = useId()
  const panelRef = useRef(null)
  const cancelRef = useRef(null)

  useEffect(() => {
    const opener = document.activeElement
    cancelRef.current?.focus()
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      // Handled here, so the game does not also treat it as pause.
      event.preventDefault()
      event.stopPropagation()
      onCancel()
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
      className="overlay-backdrop absolute inset-0 z-20 flex items-center justify-center p-4 motion-safe:animate-panel-in"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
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
        <h2 id={`${id}-title`} className="screen-title text-[clamp(1.1rem,8cqw,1.6rem)] leading-tight">
          {title}
        </h2>
        <p id={`${id}-message`} className="text-sm text-white/85">
          {message}
        </p>
        <div className="flex flex-col gap-2">
          <button type="button" ref={cancelRef} onClick={onCancel} className="menu-button-secondary">
            {cancelLabel}
          </button>
          <button type="button" onClick={onConfirm} className={danger ? 'menu-button-danger' : 'menu-button'}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
