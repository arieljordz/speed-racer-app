import { describe, expect, it, vi } from 'vitest'
import { InputHandler } from './InputHandler.js'

const STEP = 1 / 60

function createInput(options = {}) {
  const input = new InputHandler({ holdDelay: 0.25, repeatInterval: 0.15, ...options })
  input.setEnabled(true)
  return input
}

function drain(input) {
  const moves = []
  input.consumeMoves((m) => moves.push(m))
  return moves
}

function advance(input, seconds) {
  const steps = Math.round(seconds / STEP)
  for (let i = 0; i < steps; i++) input.update(STEP)
}

/** Minimal event target for keyboard tests. */
function createTarget() {
  const listeners = {}
  return {
    addEventListener: (type, fn) => ((listeners[type] ??= new Set()).add(fn)),
    removeEventListener: (type, fn) => listeners[type]?.delete(fn),
    dispatch(type, props = {}) {
      const event = { type, repeat: false, target: { tagName: 'BODY' }, preventDefault: vi.fn(), ...props }
      for (const fn of listeners[type] ?? []) fn(event)
      return event
    },
    count: () => Object.values(listeners).reduce((n, set) => n + set.size, 0),
  }
}

describe('InputHandler tap and hold', () => {
  it('moves one lane on a tap', () => {
    const input = createInput()
    input.press('left', 'keyboard')
    input.release('left', 'keyboard')
    advance(input, 1)
    expect(drain(input)).toEqual([-1])
  })

  it('repeats after the hold delay, then at the repeat interval', () => {
    const input = createInput()
    input.press('right', 'keyboard')
    expect(drain(input)).toEqual([1])

    advance(input, 0.2)
    expect(drain(input)).toEqual([]) // still inside the 0.25 s hold delay

    advance(input, 0.1) // 0.30 s: first repeat
    expect(drain(input)).toEqual([1])

    advance(input, 0.15) // 0.45 s: second repeat
    expect(drain(input)).toEqual([1])

    input.release('right', 'keyboard')
    advance(input, 1)
    expect(drain(input)).toEqual([])
  })

  it('keeps a direction held while any source holds it', () => {
    const input = createInput()
    input.press('left', 'keyboard')
    input.press('left', 'pointer:1')
    expect(drain(input)).toEqual([-1]) // second source does not add a move
    input.release('left', 'keyboard')
    expect(input.isHeld('left')).toBe(true)
    input.release('left', 'pointer:1')
    expect(input.isHeld('left')).toBe(false)
  })

  it('treats touch and keyboard sources the same way', () => {
    const keyboard = createInput()
    const touch = createInput()
    keyboard.press('left', 'keyboard')
    touch.press('left', 'pointer:7')
    advance(keyboard, 0.6)
    advance(touch, 0.6)
    expect(drain(keyboard)).toEqual(drain(touch))
  })

  it('ignores input and clears held state when disabled', () => {
    const input = createInput()
    input.press('left', 'keyboard')
    input.setEnabled(false)
    expect(input.isHeld('left')).toBe(false)
    expect(drain(input)).toEqual([])
    input.press('right', 'keyboard')
    expect(drain(input)).toEqual([])
  })
})

describe('InputHandler keyboard', () => {
  it('maps arrow keys and A/D to directions', () => {
    const input = createInput()
    const target = createTarget()
    input.attachKeyboard(target)
    for (const code of ['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD']) {
      target.dispatch('keydown', { code })
      target.dispatch('keyup', { code })
    }
    expect(drain(input)).toEqual([-1, -1, 1, 1])
  })

  it('ignores operating-system key repeat', () => {
    const input = createInput()
    const target = createTarget()
    input.attachKeyboard(target)
    target.dispatch('keydown', { code: 'ArrowLeft' })
    target.dispatch('keydown', { code: 'ArrowLeft', repeat: true })
    target.dispatch('keydown', { code: 'ArrowLeft', repeat: true })
    expect(drain(input)).toEqual([-1])
  })

  it('prevents default only for game keys', () => {
    const input = createInput()
    const target = createTarget()
    input.attachKeyboard(target)
    expect(target.dispatch('keydown', { code: 'ArrowLeft' }).preventDefault).toHaveBeenCalled()
    expect(target.dispatch('keydown', { code: 'KeyQ' }).preventDefault).not.toHaveBeenCalled()
  })

  it('ignores keys typed into editable elements', () => {
    const input = createInput()
    const target = createTarget()
    input.attachKeyboard(target)
    target.dispatch('keydown', { code: 'KeyA', target: { tagName: 'INPUT' } })
    target.dispatch('keydown', { code: 'KeyD', target: { tagName: 'DIV', isContentEditable: true } })
    expect(drain(input)).toEqual([])
  })

  it('calls onPause for Space and Escape', () => {
    const onPause = vi.fn()
    const input = createInput({ onPause })
    const target = createTarget()
    input.attachKeyboard(target)
    target.dispatch('keydown', { code: 'Space' })
    target.dispatch('keydown', { code: 'Escape' })
    expect(onPause).toHaveBeenCalledTimes(2)
  })

  it('leaves Space to a focused button', () => {
    const onPause = vi.fn()
    const input = createInput({ onPause })
    const target = createTarget()
    input.attachKeyboard(target)
    const event = target.dispatch('keydown', { code: 'Space', target: { tagName: 'BUTTON' } })
    expect(onPause).not.toHaveBeenCalled()
    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  it('releases held keys when the window loses focus', () => {
    const input = createInput()
    const target = createTarget()
    input.attachKeyboard(target)
    target.dispatch('keydown', { code: 'ArrowRight' })
    target.dispatch('blur')
    expect(input.isHeld('right')).toBe(false)
  })

  it('removes every listener on detach', () => {
    const input = createInput()
    const target = createTarget()
    const detach = input.attachKeyboard(target)
    expect(target.count()).toBeGreaterThan(0)
    detach()
    expect(target.count()).toBe(0)
  })
})

describe('InputHandler pause keys and menus', () => {
  it('does not pause when a menu already handled the key', () => {
    const onPause = vi.fn()
    const input = createInput({ onPause })
    const target = createTarget()
    input.attachKeyboard(target)
    target.dispatch('keydown', { code: 'Escape', defaultPrevented: true })
    expect(onPause).not.toHaveBeenCalled()
  })
})

describe('pedals', () => {
  const handler = () => {
    const input = new InputHandler()
    input.setEnabled(true)
    return input
  }

  it('reports gas and brake while held, brake winning', () => {
    const input = handler()
    expect(input.pedal).toBe(0)
    input.press('gas', 'keyboard')
    expect(input.pedal).toBe(1)
    input.press('brake', 'pointer:1')
    expect(input.pedal).toBe(-1)
    input.release('brake', 'pointer:1')
    expect(input.pedal).toBe(1)
    input.release('gas', 'keyboard')
    expect(input.pedal).toBe(0)
  })

  it('never queues lane moves or repeats', () => {
    const input = handler()
    input.press('gas', 'keyboard')
    input.update(2)
    const moves = []
    input.consumeMoves((d) => moves.push(d))
    expect(moves).toEqual([])
  })

  it('keeps steering and a pedal held at once (two thumbs)', () => {
    const input = handler()
    input.press('gas', 'pointer:1')
    input.press('left', 'pointer:2')
    expect(input.pedal).toBe(1)
    expect(input.isHeld('left')).toBe(true)
  })

  it('releases pedals when disabled or on releaseAll', () => {
    const input = handler()
    input.press('gas', 'pointer:1')
    input.releaseAll('pointer:1')
    expect(input.pedal).toBe(0)
    input.press('brake', 'keyboard')
    input.setEnabled(false)
    expect(input.pedal).toBe(0)
    input.press('brake', 'keyboard')
    expect(input.pedal).toBe(0)
  })

  it('maps Up/W and Down/S, and leaves them alone outside play', () => {
    const target = new EventTarget()
    const input = new InputHandler()
    const detach = input.attachKeyboard(target)
    const key = (type, code) => {
      const event = new Event(type, { cancelable: true })
      Object.assign(event, { code, repeat: false })
      target.dispatchEvent(event)
      return event
    }
    // Not playing: the key is not claimed, so menus can still scroll.
    expect(key('keydown', 'ArrowDown').defaultPrevented).toBe(false)
    input.setEnabled(true)
    expect(key('keydown', 'KeyW').defaultPrevented).toBe(true)
    expect(input.pedal).toBe(1)
    key('keyup', 'KeyW')
    key('keydown', 'ArrowDown')
    expect(input.pedal).toBe(-1)
    key('keyup', 'ArrowDown')
    key('keydown', 'ArrowUp')
    key('keydown', 'KeyS')
    expect(input.pedal).toBe(-1)
    detach()
  })
})
