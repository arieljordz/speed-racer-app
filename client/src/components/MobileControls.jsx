import { useState } from 'react'
import { ArrowLeftIcon, ArrowRightIcon, ChevronDownIcon, ChevronUpIcon } from './icons.jsx'

// On-screen controls. Each touch pointer is its own input source, so tap
// and hold follow the same rules as the keyboard, and steering and a pedal
// can be held at the same time with two thumbs.

const ARROW = { left: ArrowLeftIcon, right: ArrowRightIcon }

function ControlButton({ action, label, input, area, children, className = '' }) {
  // Lit while held: :active alone is not reliable once the pointer is
  // captured, so the pressed state is tracked here (on press and release
  // only, never per frame).
  const [pressed, setPressed] = useState(false)
  const source = (event) => `pointer:${event.pointerId}`

  const onPointerDown = (event) => {
    event.preventDefault()
    // Keep receiving this pointer's events even if the finger slides off.
    // A failed capture must not lose the press.
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId)
    } catch {
      // Pointer already gone; pointerup/cancel still release the control.
    }
    input.press(action, source(event))
    setPressed(true)
  }
  const onPointerEnd = (event) => {
    input.release(action, source(event))
    setPressed(false)
  }

  return (
    <button
      type="button"
      aria-label={label}
      tabIndex={-1}
      data-pressed={pressed ? '' : undefined}
      style={{ gridArea: area }}
      className={`control-button grid min-h-20 min-w-12 place-items-center rounded-2xl border-[3px] border-ink text-white shadow-[0_5px_0_var(--color-ink)] data-[pressed]:translate-y-1 data-[pressed]:shadow-[0_1px_0_var(--color-ink)] motion-reduce:data-[pressed]:translate-y-0 ${className}`}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onLostPointerCapture={onPointerEnd}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </button>
  )
}

/**
 * @param {{ input: object, pedals?: boolean }} props
 *   pedals: also show Brake and Gas (the Speed controls setting).
 */
export function MobileControls({ input, pedals = false }) {
  if (!input) return null
  return (
    <>
      {['left', 'right'].map((direction) => {
        const Arrow = ARROW[direction]
        return (
          <ControlButton
            key={direction}
            action={direction}
            label={direction === 'left' ? 'Move left' : 'Move right'}
            input={input}
            area={direction}
            className="bg-panel-raised data-[pressed]:bg-panel-hover"
          >
            <Arrow className="size-9" />
          </ControlButton>
        )
      })}
      {pedals && (
        <>
          <ControlButton
            action="brake"
            label="Brake"
            input={input}
            area="brake"
            className="bg-stop/85 text-ink data-[pressed]:bg-stop"
          >
            <span aria-hidden="true" className="flex flex-col items-center gap-1 font-display text-sm leading-none">
              <ChevronDownIcon className="size-6" />
              Brake
            </span>
          </ControlButton>
          <ControlButton
            action="gas"
            label="Accelerate"
            input={input}
            area="gas"
            className="bg-go/85 text-ink data-[pressed]:bg-go"
          >
            <span aria-hidden="true" className="flex flex-col items-center gap-1 font-display text-sm leading-none">
              <ChevronUpIcon className="size-6" />
              Gas
            </span>
          </ControlButton>
        </>
      )}
    </>
  )
}
