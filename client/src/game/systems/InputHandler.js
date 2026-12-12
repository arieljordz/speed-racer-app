import { INPUT } from '../config/gameConfig.js'

export const DIRECTION = { left: -1, right: 1 }

const KEY_TO_DIRECTION = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
}

// Accelerate and brake are held pedals, not lane moves.
const KEY_TO_PEDAL = {
  ArrowUp: 'gas',
  KeyW: 'gas',
  ArrowDown: 'brake',
  KeyS: 'brake',
}

const PAUSE_KEYS = new Set(['Space', 'Escape'])

function isEditableTarget(target) {
  if (!target || typeof target !== 'object') return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable === true
}

/**
 * Turns raw keyboard and pointer input into game actions.
 *
 * Every input source (keyboard, each touch pointer) calls press()/release()
 * with a source id, so keyboard and touch share the same tap and hold
 * rules. A direction stays held while any source holds it.
 *
 * Lane moves are queued and read by the engine each simulation step with
 * consumeMoves(). Accelerate and brake are pedals: press('gas' | 'brake')
 * holds one down until released, read through `pedal` (-1 brake, 0, 1
 * accelerate; brake wins if both are held). Pedals never repeat. Hold-repeat timing is driven by update(dt), so it follows
 * game time rather than the operating system's key-repeat rate.
 */
export class InputHandler {
  constructor({ onPause = () => {}, holdDelay = INPUT.holdDelay, repeatInterval = INPUT.repeatInterval } = {}) {
    this.onPause = onPause
    this.holdDelay = holdDelay
    this.repeatInterval = repeatInterval
    this.enabled = false

    this.held = {
      left: { sources: new Set(), timer: 0 },
      right: { sources: new Set(), timer: 0 },
    }
    this.pedals = { gas: new Set(), brake: new Set() }
    // Reused between steps to avoid per-frame allocations.
    this.moveQueue = []
  }

  /** Only accept movement input while gameplay is active. */
  setEnabled(enabled) {
    this.enabled = enabled
    if (!enabled) {
      this.releaseAll()
      this.moveQueue.length = 0
    }
  }

  press(direction, source) {
    const pedal = this.pedals[direction]
    if (pedal) {
      if (this.enabled) pedal.add(source)
      return
    }
    const state = this.held[direction]
    if (!state || !this.enabled) return
    const wasHeld = state.sources.size > 0
    state.sources.add(source)
    if (!wasHeld) {
      this.moveQueue.push(DIRECTION[direction])
      state.timer = this.holdDelay
    }
  }

  release(direction, source) {
    const pedal = this.pedals[direction]
    if (pedal) {
      pedal.delete(source)
      return
    }
    const state = this.held[direction]
    if (!state) return
    state.sources.delete(source)
  }

  /** Release every held input from one source, or from all sources. */
  releaseAll(source) {
    for (const state of Object.values(this.held)) {
      if (source === undefined) state.sources.clear()
      else state.sources.delete(source)
    }
    for (const sources of Object.values(this.pedals)) {
      if (source === undefined) sources.clear()
      else sources.delete(source)
    }
  }

  /** -1 while braking, 1 while accelerating, otherwise 0. Brake wins. */
  get pedal() {
    if (this.pedals.brake.size > 0) return -1
    if (this.pedals.gas.size > 0) return 1
    return 0
  }

  isPedalHeld(name) {
    return this.pedals[name].size > 0
  }

  isHeld(direction) {
    return this.held[direction].sources.size > 0
  }

  /** Advance hold-repeat timers by one simulation step. */
  update(dt) {
    for (const direction of ['left', 'right']) {
      const state = this.held[direction]
      if (state.sources.size === 0) continue
      state.timer -= dt
      while (state.timer <= 0) {
        this.moveQueue.push(DIRECTION[direction])
        state.timer += this.repeatInterval
      }
    }
  }

  /**
   * Calls fn(delta) for each queued lane move (-1 or +1), then clears the
   * queue.
   */
  consumeMoves(fn) {
    for (let i = 0; i < this.moveQueue.length; i++) fn(this.moveQueue[i])
    this.moveQueue.length = 0
  }

  /**
   * Listens for game keys on the given target (usually window).
   * @returns {() => void} function that removes the listeners
   */
  attachKeyboard(target) {
    const onKeyDown = (event) => {
      if (isEditableTarget(event.target)) return
      const pedal = KEY_TO_PEDAL[event.code]
      if (pedal) {
        // Only claimed while playing, so Up/Down still scroll menu panels.
        if (!this.enabled) return
        event.preventDefault()
        this.press(pedal, 'keyboard')
        return
      }
      const direction = KEY_TO_DIRECTION[event.code]
      if (direction) {
        event.preventDefault()
        // Ignore OS key repeat: hold-repeat is handled in update().
        if (!event.repeat) this.press(direction, 'keyboard')
        return
      }
      // A menu panel may already have handled the key (e.g. Esc = Back).
      if (PAUSE_KEYS.has(event.code) && !event.defaultPrevented) {
        // Only claim Space/Escape when nothing else (e.g. a focused menu
        // button) should handle them.
        if (event.code === 'Space' && event.target?.tagName === 'BUTTON') return
        event.preventDefault()
        if (!event.repeat) this.onPause()
      }
    }

    const onKeyUp = (event) => {
      const pedal = KEY_TO_PEDAL[event.code]
      if (pedal) this.release(pedal, 'keyboard')
      const direction = KEY_TO_DIRECTION[event.code]
      if (direction) this.release(direction, 'keyboard')
    }

    // Keys released while the window is unfocused never fire keyup.
    const onBlur = () => this.releaseAll()

    target.addEventListener('keydown', onKeyDown)
    target.addEventListener('keyup', onKeyUp)
    target.addEventListener('blur', onBlur)
    return () => {
      target.removeEventListener('keydown', onKeyDown)
      target.removeEventListener('keyup', onKeyUp)
      target.removeEventListener('blur', onBlur)
    }
  }
}
