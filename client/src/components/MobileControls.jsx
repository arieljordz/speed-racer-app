import { useState } from 'react'

// On-screen controls. Each touch pointer is its own input source, so tap
// and hold follow the same rules as the keyboard, and steering and a pedal
// can be held at the same time with two thumbs.

const SYMBOL = { left: '◀', right: '▶' }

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
      className={`control-button grid min-h-20 min-w-12 place-items-center rounded-xl border-2 border-white/25 bg-white/10 text-white data-[pressed]:bg-white/30 ${className}`}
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
      {['left', 'right'].map((direction) => (
        <ControlButton
          key={direction}
          action={direction}
          label={direction === 'left' ? 'Move left' : 'Move right'}
          input={input}
          area={direction}
          className="text-4xl"
        >
          <span aria-hidden="true">{SYMBOL[direction]}</span>
        </ControlButton>
      ))}
      {pedals && (
        <>
          <ControlButton
            action="brake"
            label="Brake"
            input={input}
            area="brake"
            className="font-mono text-sm font-bold tracking-widest data-[pressed]:border-red-400 data-[pressed]:bg-red-500/50"
          >
            <span aria-hidden="true" className="flex flex-col items-center leading-tight">
              <span className="text-xl">▼</span>BRAKE
            </span>
          </ControlButton>
          <ControlButton
            action="gas"
            label="Accelerate"
            input={input}
            area="gas"
            className="font-mono text-sm font-bold tracking-widest data-[pressed]:border-green-300 data-[pressed]:bg-green-500/50"
          >
            <span aria-hidden="true" className="flex flex-col items-center leading-tight">
              <span className="text-xl">▲</span>GAS
            </span>
          </ControlButton>
        </>
      )}
    </>
  )
}
