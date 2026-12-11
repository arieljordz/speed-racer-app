// On-screen Left/Right controls. Each touch pointer is its own input
// source, so tap and hold follow the same rules as the keyboard.

function ControlButton({ direction, label, input, area }) {
  const source = (event) => `pointer:${event.pointerId}`

  const onPointerDown = (event) => {
    event.preventDefault()
    // Keep receiving this pointer's events even if the finger slides off.
    event.currentTarget.setPointerCapture?.(event.pointerId)
    input.press(direction, source(event))
  }
  const onPointerEnd = (event) => input.release(direction, source(event))

  return (
    <button
      type="button"
      aria-label={label}
      tabIndex={-1}
      style={{ gridArea: area }}
      className="control-button grid min-h-20 min-w-20 place-items-center rounded-xl border-2 border-white/25 bg-white/10 text-4xl text-white active:bg-white/30"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onLostPointerCapture={onPointerEnd}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span aria-hidden="true">{direction === 'left' ? '◀' : '▶'}</span>
    </button>
  )
}

export function MobileControls({ input }) {
  if (!input) return null
  return (
    <>
      <ControlButton direction="left" label="Move left" input={input} area="left" />
      <ControlButton direction="right" label="Move right" input={input} area="right" />
    </>
  )
}
