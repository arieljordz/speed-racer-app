import { LOOP } from '../config/gameConfig.js'

/**
 * Fixed-timestep game loop driven by requestAnimationFrame.
 *
 * `update(step)` always receives the same step size, so the simulation
 * behaves identically at 60 Hz, 120 Hz or any other refresh rate.
 * `render(alpha)` runs once per animation frame; alpha (0..1) is how far
 * real time has progressed toward the next simulation step, for
 * interpolating positions.
 */
export class GameLoop {
  constructor({
    update,
    render,
    fixedStep = LOOP.fixedStep,
    maxFrameTime = LOOP.maxFrameTime,
    requestFrame = (cb) => requestAnimationFrame(cb),
    cancelFrame = (id) => cancelAnimationFrame(id),
  }) {
    this.update = update
    this.render = render
    this.fixedStep = fixedStep
    this.maxFrameTime = maxFrameTime
    this.requestFrame = requestFrame
    this.cancelFrame = cancelFrame

    this.running = false
    this.frameId = null
    this.lastTime = null
    this.accumulator = 0
    this.tick = this.tick.bind(this)
  }

  start() {
    if (this.running) return
    this.running = true
    this.lastTime = null
    this.accumulator = 0
    this.frameId = this.requestFrame(this.tick)
  }

  stop() {
    this.running = false
    if (this.frameId !== null) {
      this.cancelFrame(this.frameId)
      this.frameId = null
    }
  }

  /** @param {number} timestamp milliseconds, as passed by requestAnimationFrame */
  tick(timestamp) {
    if (!this.running) return

    if (this.lastTime === null) {
      // First frame after start: nothing has elapsed yet.
      this.lastTime = timestamp
    }
    const frameTime = Math.min((timestamp - this.lastTime) / 1000, this.maxFrameTime)
    this.lastTime = timestamp
    this.accumulator += Math.max(0, frameTime)

    while (this.accumulator >= this.fixedStep) {
      this.update(this.fixedStep)
      this.accumulator -= this.fixedStep
      // update() may have stopped the loop (e.g. pause or game over).
      if (!this.running) break
    }

    this.render(this.accumulator / this.fixedStep)

    if (this.running) {
      this.frameId = this.requestFrame(this.tick)
    }
  }
}
