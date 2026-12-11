import { COLORS, ENEMY, WORLD } from '../config/gameConfig.js'
import { EnemyCar } from '../entities/EnemyCar.js'
import { PlayerCar } from '../entities/PlayerCar.js'
import { Road } from '../entities/Road.js'
import { drawCar } from '../render/carSprite.js'
import { DifficultyManager } from '../systems/DifficultyManager.js'
import { InputHandler } from '../systems/InputHandler.js'
import { ScoreManager } from '../systems/ScoreManager.js'
import { SpawnManager } from '../systems/SpawnManager.js'
import { boxesOverlap } from './Collision.js'
import { GameLoop } from './GameLoop.js'

export const GAME_STATE = {
  ready: 'ready',
  running: 'running',
  paused: 'paused',
  gameOver: 'gameOver',
}

// How often HUD values are pushed to React (seconds). Keeps React updates
// out of the per-frame loop.
const HUD_INTERVAL = 0.1

/**
 * Owns the simulation and drawing. Knows nothing about React: the UI talks
 * to it through methods (start, pause, resume, input) and receives updates
 * through the onStateChange, onHud and onGameOver callbacks.
 */
export class GameEngine {
  constructor({
    onStateChange = () => {},
    onHud = () => {},
    onGameOver = () => {},
    random = Math.random,
    loopOptions = {},
  } = {}) {
    this.onStateChange = onStateChange
    this.onHud = onHud
    this.onGameOver = onGameOver

    this.state = GAME_STATE.ready
    this.ctx = null
    this.player = new PlayerCar()
    this.road = new Road()
    this.enemies = Array.from({ length: ENEMY.poolSize }, () => new EnemyCar())
    this.difficulty = new DifficultyManager()
    this.score = new ScoreManager()
    this.spawner = new SpawnManager({ random })
    this.spawnEnemy = this.spawnEnemy.bind(this)
    this.crash = null
    this.hudTimer = 0
    this.lastHud = { score: -1, speed: -1, distance: -1 }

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

  /** Replace the callback that receives the result when a run ends. */
  setGameOverHandler(handler) {
    this.onGameOver = handler ?? (() => {})
  }

  setState(state) {
    if (this.state === state) return
    this.state = state
    this.input.setEnabled(state === GAME_STATE.running)
    this.onStateChange(state)
  }

  resetRun() {
    this.player.reset()
    this.road.reset()
    for (const enemy of this.enemies) enemy.active = false
    this.difficulty.update(0)
    this.score.reset()
    this.spawner.reset()
    this.crash = null
    this.hudTimer = 0
    this.lastHud.score = -1
  }

  /** Start a new run from the beginning (also used to restart). */
  start() {
    this.loop.stop()
    this.resetRun()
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

  /** Abandon the current run and show the start screen. */
  returnToMenu() {
    this.loop.stop()
    this.resetRun()
    this.setState(GAME_STATE.ready)
    this.render(1)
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

  /** Activates a pooled enemy car. Returns it, or null if the pool is full. */
  spawnEnemy(lane, y, color = ENEMY.colors[0]) {
    const enemy = this.enemies.find((e) => !e.active)
    if (!enemy) return null
    enemy.spawn(lane, y, color)
    return enemy
  }

  get enemyScreenSpeed() {
    return this.difficulty.speed * ENEMY.relativeSpeed
  }

  update(dt) {
    this.input.update(dt)
    this.input.consumeMoves((delta) => this.player.moveBy(delta))
    this.player.update(dt)

    this.difficulty.update(this.distanceMeters)
    this.road.update(dt, this.difficulty.speed)

    const enemySpeed = this.enemyScreenSpeed
    this.spawner.update(dt, enemySpeed, this.difficulty, this.spawnEnemy)

    const player = this.player
    const playerBounds = player.getBounds()
    const playerBottom = player.y + player.height
    for (const enemy of this.enemies) {
      if (!enemy.active) continue
      enemy.update(dt, enemySpeed)

      if (boxesOverlap(playerBounds, enemy.getBounds())) {
        this.endRun(enemy)
        return
      }
      // Passed once its top edge is below the player's bottom edge.
      if (!enemy.passed && enemy.y > playerBottom) {
        enemy.passed = true
        this.score.addPassedCar()
      }
      if (enemy.y > WORLD.height) enemy.active = false
    }

    this.hudTimer += dt
    if (this.hudTimer >= HUD_INTERVAL) {
      this.hudTimer = 0
      this.emitHud(false)
    }
  }

  endRun(enemy) {
    // Crash point: midway between the two cars, for the burst effect.
    this.crash = {
      x: (this.player.x + enemy.x) / 2,
      y: (this.player.y + enemy.y + enemy.height) / 2,
    }
    // Freeze positions so the final frame shows exactly where they hit.
    this.player.prevX = this.player.x
    for (const e of this.enemies) e.prevY = e.y
    this.road.prevDistance = this.road.distance

    this.loop.stop()
    this.emitHud(true)
    this.setState(GAME_STATE.gameOver)
    this.render(1)
    this.onGameOver(this.result)
  }

  /** Summary of the current run. */
  get result() {
    return {
      score: this.currentScore,
      distance: this.distanceMeters,
      carsPassed: this.score.carsPassed,
    }
  }

  get currentScore() {
    return this.score.scoreFor(this.road.distance)
  }

  /** Distance travelled in whole meters. */
  get distanceMeters() {
    return this.score.metersFromUnits(this.road.distance)
  }

  /** Current speed in km/h, for display only. */
  get speedKmh() {
    return Math.round((this.difficulty.speed / this.score.config.unitsPerMeter) * 3.6)
  }

  emitHud(force) {
    const score = this.currentScore
    const speed = this.speedKmh
    const distance = this.distanceMeters
    const last = this.lastHud
    if (!force && score === last.score && speed === last.speed && distance === last.distance) return
    last.score = score
    last.speed = speed
    last.distance = distance
    this.onHud({ score, speed, distance })
  }

  render(alpha) {
    const ctx = this.ctx
    if (!ctx) return
    ctx.fillStyle = COLORS.background
    ctx.fillRect(0, 0, WORLD.width, WORLD.height)
    this.road.draw(ctx, alpha)

    for (const enemy of this.enemies) {
      if (!enemy.active) continue
      drawCar(ctx, enemy.color, enemy.x, enemy.renderY(alpha), enemy.width, enemy.height)
    }

    const player = this.player
    drawCar(ctx, COLORS.player, player.renderX(alpha), player.y, player.width, player.height)

    if (this.crash) drawCrash(ctx, this.crash.x, this.crash.y)
  }
}

/** Simple pixel burst marking the collision point. */
function drawCrash(ctx, x, y) {
  const cx = Math.round(x)
  const cy = Math.round(y)
  ctx.fillStyle = COLORS.crashOuter
  ctx.fillRect(cx - 10, cy - 2, 20, 4)
  ctx.fillRect(cx - 2, cy - 10, 4, 20)
  ctx.fillRect(cx - 7, cy - 7, 4, 4)
  ctx.fillRect(cx + 3, cy - 7, 4, 4)
  ctx.fillRect(cx - 7, cy + 3, 4, 4)
  ctx.fillRect(cx + 3, cy + 3, 4, 4)
  ctx.fillStyle = COLORS.crashInner
  ctx.fillRect(cx - 4, cy - 4, 8, 8)
}
