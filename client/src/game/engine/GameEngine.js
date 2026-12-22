import { COLORS, DIFFICULTY, EFFECTS, ENEMY, MOTION, WORLD } from '../config/gameConfig.js'
import { EnemyCar } from '../entities/EnemyCar.js'
import { PlayerCar } from '../entities/PlayerCar.js'
import { Road } from '../entities/Road.js'
import { drawBrakeLights, drawCrash, drawExhaust, drawPopup, drawSpeedStreaks, shakeOffset } from '../render/effects.js'
import { getRacer } from '../config/racers.js'
import { ENEMY_MODELS, TREAD_FRAMES, TREAD_STEP, drawCar, drawRacer } from '../render/sprites.js'
import { DifficultyManager } from '../systems/DifficultyManager.js'
import { InputHandler } from '../systems/InputHandler.js'
import { ScoreManager } from '../systems/ScoreManager.js'
import { SpawnManager } from '../systems/SpawnManager.js'
import { SpeedControl, multiplierFor } from '../systems/SpeedControl.js'
import { boxesOverlap } from './Collision.js'
import { GameLoop } from './GameLoop.js'

export const GAME_STATE = {
  ready: 'ready',
  running: 'running',
  paused: 'paused',
  // The run has ended and the crash is animating; no input is accepted.
  crashing: 'crashing',
  gameOver: 'gameOver',
}

/**
 * Events reported through onEvent, for sound and haptics:
 *   start, move, pass, crash, gameOver
 */
export const GAME_EVENT = {
  start: 'start',
  move: 'move',
  pass: 'pass',
  crash: 'crash',
  gameOver: 'gameOver',
}

// How often HUD values are pushed to React (seconds). Keeps React updates
// out of the per-frame loop.
const HUD_INTERVAL = 0.1

/**
 * Owns the simulation and drawing. Knows nothing about React: the UI talks
 * to it through methods (start, pause, resume, input) and receives updates
 * through the onStateChange, onHud, onEvent and onGameOver callbacks.
 */
export class GameEngine {
  constructor({
    onStateChange = () => {},
    onHud = () => {},
    onEvent = () => {},
    onGameOver = () => {},
    random = Math.random,
    reducedMotion = false,
    racerId,
    loopOptions = {},
  } = {}) {
    this.onStateChange = onStateChange
    this.onHud = onHud
    this.onEvent = onEvent
    this.onGameOver = onGameOver
    this.random = random
    this.reducedMotion = reducedMotion

    this.state = GAME_STATE.ready
    this.ctx = null
    this.view = null
    this.player = new PlayerCar()
    this.road = new Road()
    this.enemies = Array.from({ length: ENEMY.poolSize }, () => new EnemyCar())
    this.popups = Array.from({ length: EFFECTS.popupPoolSize }, () => ({ active: false, x: 0, y: 0, age: 0, text: '' }))
    // Visual only: exhaust puffs behind the player's car.
    this.exhaust = Array.from({ length: EFFECTS.exhaustPoolSize }, () => ({ active: false, x: 0, y: 0, age: 0 }))
    this.exhaustTimer = 0
    this.exhaustSide = 1
    this.difficulty = new DifficultyManager()
    // Accelerate/brake around the difficulty's cruise speed.
    this.speedControl = new SpeedControl()
    this.speed = DIFFICULTY.startSpeed
    this.multiplier = 1
    this.braking = false
    this.score = new ScoreManager()
    this.spawner = new SpawnManager({ random })
    this.setRacer(racerId)
    this.spawnEnemy = this.spawnEnemy.bind(this)
    this.crash = null
    this.hudTimer = 0
    this.elapsed = 0
    this.lastHud = { score: -1, speed: -1, distance: -1, multiplier: -1, carsPassed: -1 }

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
      // Cartoon sprites are cached at screen resolution; smoothing keeps
      // sub-pixel motion soft instead of jagged.
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      this.render(1)
    }
  }

  /**
   * Hands the drawing to another renderer, such as the 3D view: an object
   * with render(engine, alpha, ctx), where ctx is a transparent canvas on
   * top for flat effects. Null returns to the built-in 2D drawing.
   */
  setView(view) {
    this.view = view
    this.render(1)
  }

  /** Replace the callback that receives the result when a run ends. */
  setGameOverHandler(handler) {
    this.onGameOver = handler ?? (() => {})
  }

  /** Replace the callback that receives gameplay events (for sound). */
  setEventHandler(handler) {
    this.onEvent = handler ?? (() => {})
  }

  /**
   * Chooses the player's racer (looks only; handling is the same for all).
   * Unknown IDs fall back to the default racer.
   */
  setRacer(racerId) {
    this.racer = getRacer(racerId)
    this.spawner.setExcludedColors(this.racer.trafficAvoid)
    this.render(1)
  }

  /** Turns screen shake off for players who prefer reduced motion. */
  setReducedMotion(reducedMotion) {
    this.reducedMotion = reducedMotion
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
    for (const popup of this.popups) popup.active = false
    for (const puff of this.exhaust) puff.active = false
    this.exhaustTimer = 0
    this.difficulty.update(0)
    this.speedControl.reset()
    this.speed = this.difficulty.speed
    this.multiplier = 1
    this.braking = false
    this.score.reset()
    this.spawner.reset()
    this.crash = null
    this.hudTimer = 0
    this.lastHud.score = -1
    // Seconds of actual play (paused time and the crash animation excluded).
    this.elapsed = 0
  }

  /** Start a new run from the beginning (also used to restart). */
  start() {
    this.loop.stop()
    this.resetRun()
    this.setState(GAME_STATE.running)
    this.emitHud(true)
    this.onEvent(GAME_EVENT.start)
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
  spawnEnemy(lane, y, color = ENEMY.colors[0], model) {
    const enemy = this.enemies.find((e) => !e.active)
    if (!enemy) return null
    const chosen = model ?? ENEMY_MODELS[Math.floor(this.random() * ENEMY_MODELS.length) % ENEMY_MODELS.length]
    enemy.spawn(lane, y, color, chosen)
    return enemy
  }

  get enemyScreenSpeed() {
    return this.speed * ENEMY.relativeSpeed
  }

  update(dt) {
    this.updatePopups(dt)
    this.updateExhaust(dt)
    if (this.state === GAME_STATE.crashing) {
      this.updateCrash(dt)
      return
    }

    this.elapsed += dt
    this.input.update(dt)
    this.input.consumeMoves((delta) => {
      if (this.player.moveBy(delta)) this.onEvent(GAME_EVENT.move)
    })
    this.player.update(dt)

    this.difficulty.update(this.distanceMeters)
    const cruise = this.difficulty.speed
    const pedal = this.input.pedal
    this.braking = pedal < 0
    this.speedControl.update(dt, pedal)
    this.speed = this.speedControl.speedFor(cruise)
    this.multiplier = multiplierFor(cruise, this.speed)
    const before = this.road.distance
    this.road.update(dt, this.speed)
    this.score.addDistance(this.road.distance - before, this.multiplier)

    // Rows are spaced for the cruise speed, so accelerating leaves less
    // time to react (the risk that earns the higher multiplier).
    const enemySpeed = this.enemyScreenSpeed
    this.spawner.update(dt, enemySpeed, this.difficulty, this.spawnEnemy, cruise * ENEMY.relativeSpeed)

    const player = this.player
    const playerBounds = player.getBounds()
    const playerBottom = player.y + player.height
    for (const enemy of this.enemies) {
      if (!enemy.active) continue
      enemy.update(dt, enemySpeed)

      if (boxesOverlap(playerBounds, enemy.getBounds())) {
        this.beginCrash(enemy)
        return
      }
      // Passed once its top edge is below the player's bottom edge.
      if (!enemy.passed && enemy.y > playerBottom) {
        enemy.passed = true
        this.score.addPassedCar()
        this.showPopup(enemy.x, player.y + player.height / 2, `+${this.score.config.passBonus}`)
        this.onEvent(GAME_EVENT.pass)
      }
      if (enemy.y > WORLD.height) enemy.active = false
    }

    this.hudTimer += dt
    if (this.hudTimer >= HUD_INTERVAL) {
      this.hudTimer = 0
      this.emitHud(false)
    }
  }

  showPopup(x, y, text) {
    const popup = this.popups.find((p) => !p.active)
    if (!popup) return
    popup.active = true
    popup.x = x
    popup.y = y
    popup.age = 0
    popup.text = text
  }

  updatePopups(dt) {
    for (const popup of this.popups) {
      if (!popup.active) continue
      popup.age += dt
      if (popup.age >= EFFECTS.popupDuration) popup.active = false
    }
  }

  /**
   * Exhaust puffs drift back with the road and fade. Visual only, and it
   * never uses this.random, so gameplay stays the same with or without it.
   */
  updateExhaust(dt) {
    const drift = this.speed * 0.35
    for (const puff of this.exhaust) {
      if (!puff.active) continue
      puff.age += dt
      puff.y += drift * dt
      if (puff.age >= EFFECTS.exhaustLife) puff.active = false
    }
    if (this.state !== GAME_STATE.running || this.reducedMotion) return
    this.exhaustTimer += dt
    // More puffs while accelerating, fewer while braking.
    if (this.exhaustTimer < EFFECTS.exhaustInterval / this.speedControl.factor) return
    this.exhaustTimer = 0
    const puff = this.exhaust.find((p) => !p.active)
    if (!puff) return
    // Alternate between two tailpipes.
    this.exhaustSide = -this.exhaustSide
    puff.active = true
    puff.age = 0
    puff.x = this.player.x + this.exhaustSide * 3
    puff.y = this.player.y + this.player.height
  }

  /** 0 at start speed .. 1 at max cruise speed or faster, from the actual speed. */
  get speedFraction() {
    const range = DIFFICULTY.maxSpeed - DIFFICULTY.startSpeed
    return Math.min(1, Math.max(0, (this.speed - DIFFICULTY.startSpeed) / range))
  }

  beginCrash(enemy) {
    // Crash point: midway between the two cars, for the burst effect.
    this.crash = {
      x: (this.player.x + enemy.x) / 2,
      y: (this.player.y + enemy.y + enemy.height) / 2,
      time: 0,
      // The car that was hit, so a view can make it react.
      enemy,
    }
    // Freeze positions so the wreck stays exactly where it happened.
    this.player.prevX = this.player.x
    for (const e of this.enemies) e.prevY = e.y
    this.road.prevDistance = this.road.distance

    this.emitHud(true)
    this.setState(GAME_STATE.crashing)
    this.onEvent(GAME_EVENT.crash)
  }

  updateCrash(dt) {
    this.crash.time += dt
    if (this.crash.time >= EFFECTS.crashDuration) this.finishRun()
  }

  /** Goes straight to the game-over screen, once the crash has been seen. */
  skipCrash() {
    if (this.canSkipCrash) this.finishRun()
  }

  get canSkipCrash() {
    return this.state === GAME_STATE.crashing && this.crash.time >= EFFECTS.crashSkipAfter
  }

  finishRun() {
    this.loop.stop()
    this.setState(GAME_STATE.gameOver)
    this.render(1)
    this.onEvent(GAME_EVENT.gameOver)
    this.onGameOver(this.result)
  }

  /** Summary of the current run. Duration is seconds of play, to 0.1 s. */
  get result() {
    return {
      score: this.currentScore,
      distance: this.distanceMeters,
      carsPassed: this.score.carsPassed,
      duration: Math.round(this.elapsed * 10) / 10,
      gameMode: 'classic',
    }
  }

  get currentScore() {
    return this.score.total
  }

  /** Distance travelled in whole meters. */
  get distanceMeters() {
    return this.score.metersFromUnits(this.road.distance)
  }

  /** Current speed in km/h, for display only. */
  get speedKmh() {
    return Math.round((this.speed / this.score.config.unitsPerMeter) * 3.6)
  }

  emitHud(force) {
    const score = this.currentScore
    const speed = this.speedKmh
    const distance = this.distanceMeters
    // Shown to one decimal, e.g. x1.6.
    const multiplier = Math.round(this.multiplier * 10) / 10
    // Lets the HUD react to each pass bonus (the score chip bumps).
    const carsPassed = this.score.carsPassed
    const last = this.lastHud
    if (
      !force &&
      score === last.score &&
      speed === last.speed &&
      distance === last.distance &&
      multiplier === last.multiplier &&
      carsPassed === last.carsPassed
    )
      return
    last.score = score
    last.speed = speed
    last.distance = distance
    last.multiplier = multiplier
    last.carsPassed = carsPassed
    this.onHud({ score, speed, distance, multiplier, carsPassed })
  }

  render(alpha) {
    const ctx = this.ctx
    if (!ctx) return
    if (this.view) {
      this.view.render(this, alpha, ctx)
      return
    }
    ctx.fillStyle = COLORS.background
    ctx.fillRect(0, 0, WORLD.width, WORLD.height)

    const crash = this.crash
    const shaking = crash && !this.reducedMotion && this.state === GAME_STATE.crashing
    if (shaking) {
      const [dx, dy] = shakeOffset(crash.time)
      ctx.save()
      ctx.translate(dx, dy)
    }

    this.road.draw(ctx, alpha)

    // Visual motion only; hitboxes never move with it.
    const animate = !this.reducedMotion && this.state !== GAME_STATE.ready
    const distance = this.road.renderDistance(alpha)
    const speed = this.speedFraction
    const bobPhase = this.elapsed * Math.PI * 2 * (MOTION.bobBaseHz + MOTION.bobSpeedHz * speed)
    if (animate && this.state === GAME_STATE.running) {
      const intensity = (speed - EFFECTS.streakFromSpeed) / (1 - EFFECTS.streakFromSpeed)
      drawSpeedStreaks(ctx, distance, intensity)
    }

    // Enemies drive forward too, so their tyres turn slower than ours.
    const enemyTread = Math.floor((distance * (1 - ENEMY.relativeSpeed)) / TREAD_STEP)
    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i]
      if (!enemy.active) continue
      const bob = animate ? Math.sin(bobPhase * 0.8 + i * 1.7) * MOTION.bobAmplitude : 0
      drawCar(
        ctx,
        enemy.model,
        enemy.color,
        enemy.x,
        enemy.renderY(alpha) + bob,
        enemy.width,
        enemy.height,
        (enemyTread + i) % TREAD_FRAMES,
      )
    }

    if (animate) drawExhaust(ctx, this.exhaust)

    const player = this.player
    const px = player.renderX(alpha)
    const tread = Math.floor(distance / TREAD_STEP) % TREAD_FRAMES
    const crashed = this.state === GAME_STATE.crashing || this.state === GAME_STATE.gameOver
    const lean = animate && !crashed ? player.leanAmount() : 0
    const bob = animate && !crashed ? Math.sin(bobPhase) * MOTION.bobAmplitude : 0
    if (lean) {
      // Tilt around the car's centre.
      const cy = player.y + player.height / 2
      ctx.save()
      ctx.translate(px, cy)
      ctx.rotate((lean * MOTION.leanDegrees * Math.PI) / 180)
      ctx.translate(-px, -cy)
    }
    drawRacer(ctx, this.racer, px, player.y + bob, player.width, player.height, tread)
    if (this.braking && !crashed) drawBrakeLights(ctx, px, player.y + bob, player.width, player.height)
    if (lean) ctx.restore()

    if (crash) {
      const progress = Math.min(1, crash.time / EFFECTS.burstDuration)
      drawCrash(ctx, crash.x, crash.y, progress, crash.time)
    }

    for (const popup of this.popups) {
      if (popup.active) drawPopup(ctx, popup)
    }

    if (shaking) ctx.restore()
  }
}
