import { COLORS, SCORE, SPEED, WORLD } from '../config/gameConfig.js'
import { PlayerCar } from '../entities/PlayerCar.js'
import { Road } from '../entities/Road.js'
import { drawCar } from '../render/carSprite.js'
import { InputHandler } from '../systems/InputHandler.js'
import { GameLoop } from './GameLoop.js'

export const GAME_STATE = {
  ready: 'ready',
  running: 'running',
  paused: 'paused',
}

// How often HUD values are pushed to React (seconds). Keeps React updates
// out of the per-frame loop.
const HUD_INTERVAL = 0.1

/**
 * Owns the simulation and drawing. Knows nothing about React: the UI talks
 * to it through methods (start, pause, resume, input) and receives updates
 * through the onStateChange and onHud callbacks.
 */
export class GameEngine {
  constructor({ onStateChange = () => {}, onHud = () => {}, loopOptions = {} } = {}) {
    this.onStateChange = onStateChange
    this.onHud = onHud

    this.state = GAME_STATE.ready
    this.ctx = null
    this.player = new PlayerCar()
    this.road = new Road()
    this.speed = SPEED.start
    this.hudTimer = 0
    this.lastHud = { distance: -1, speed: -1 }

    this.input = new InputHandler({ onPause: () => this.togglePause() })
    this.loop = new GameLoop({
      update: (dt) => this.update(dt),
      render: (alpha) => this.render(alpha),
      ...loopOptions,
    })
  }

  /** Attach a 2D context whose transform already maps world units to pixels. */
  setContext(ctx) {
    this.ctx = ctx
    if (ctx) {
      ctx.imageSmoothingEnabled = false
      this.render(1)
    }
  }

  setState(state) {
    if (this.state === state) return
    this.state = state
    this.input.setEnabled(state === GAME_STATE.running)
    this.onStateChange(state)
  }

  /** Start a new run from the beginning. */
  start() {
    this.player.reset()
    this.road.reset()
    this.speed = SPEED.start
    this.hudTimer = 0
    this.lastHud = { distance: -1, speed: -1 }
    this.setState(GAME_STATE.running)
    this.emitHud(true)
    this.loop.start()
  }

  pause() {
    if (this.state !== GAME_STATE.running) return
    this.setState(GAME_STATE.paused)
    this.loop.stop()
    // Draw the final interpolated positions so the frozen frame is exact.
    this.render(1)
  }

  resume() {
    if (this.state !== GAME_STATE.paused) return
    this.setState(GAME_STATE.running)
    this.loop.start()
  }

  togglePause() {
    if (this.state === GAME_STATE.running) this.pause()
    else if (this.state === GAME_STATE.paused) this.resume()
  }

  /**
   * Stops the loop and drops the canvas. The engine can be used again
   * afterwards (React StrictMode unmounts and remounts effects in dev).
   */
  destroy() {
    this.loop.stop()
    this.input.setEnabled(false)
    this.ctx = null
  }

  update(dt) {
    this.input.update(dt)
    this.input.consumeMoves((delta) => this.player.moveBy(delta))
    this.player.update(dt)
    this.road.update(dt, this.speed)

    this.hudTimer += dt
    if (this.hudTimer >= HUD_INTERVAL) {
      this.hudTimer = 0
      this.emitHud(false)
    }
  }

  /** Distance travelled in whole meters. */
  get distanceMeters() {
    return Math.floor(this.road.distance / SCORE.unitsPerMeter)
  }

  /** Current speed in km/h, for display only. */
  get speedKmh() {
    return Math.round((this.speed / SCORE.unitsPerMeter) * 3.6)
  }

  emitHud(force) {
    const distance = this.distanceMeters
    const speed = this.speedKmh
    if (!force && distance === this.lastHud.distance && speed === this.lastHud.speed) return
    this.lastHud.distance = distance
    this.lastHud.speed = speed
    this.onHud({ distance, speed })
  }

  render(alpha) {
    const ctx = this.ctx
    if (!ctx) return
    ctx.fillStyle = COLORS.background
    ctx.fillRect(0, 0, WORLD.width, WORLD.height)
    this.road.draw(ctx, alpha)

    const player = this.player
    drawCar(ctx, COLORS.player, player.renderX(alpha), player.y, player.width, player.height)
  }
}
