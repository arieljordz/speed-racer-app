import { DirectionalLight, Fog, HemisphereLight, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, SphereGeometry, Vector3, WebGLRenderer } from 'three'
import { COLORS, EFFECTS, ENEMY, MOTION, RENDER3D, ROAD, WORLD } from '../config/gameConfig.js'
import { GAME_STATE } from '../engine/GameEngine.js'
import { drawPopup, shakeOffset } from '../render/effects.js'
import { hash01 } from '../render/roadArt.js'
import { cameraPose, groundDepth, groundScreenY, sceneX, sceneZ } from './camera.js'
import { CarFactory } from './Car3D.js'
import { CollisionEffects } from './CollisionEffects.js'
import { pushDirection, pushIn, slowMotion, tumblePose, wreckPose } from './crashMotion.js'
import { createOutlineMaterial, createShadowMaterial, createToonMaterial, paintTexture } from './materials.js'
import { QualityGovernor } from './QualityGovernor.js'
import { Track3D } from './Track3D.js'

const point = new Vector3()
const crashPoint = new Vector3()
const STILL = [0, 0]

/**
 * Draws a GameEngine in 3D. It only reads the engine, so the simulation,
 * hitboxes and scoring are the same with or without it. The "+10" is drawn
 * with the 2D view's own code on the transparent canvas above, at the
 * projected position.
 */
export class SceneView {
  constructor(canvas) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.quality = new QualityGovernor()
    this.size = null
    this.lastFrame = 0
    this.overlayDirty = true

    this.pose = cameraPose()
    this.camera = new PerspectiveCamera(this.pose.fov, WORLD.width / WORLD.height, 20, 2000)
    this.camera.rotation.x = -this.pose.pitch
    this.fogNear = groundDepth(RENDER3D.haze.startY, this.pose)
    this.fogFar = groundDepth(RENDER3D.haze.fullY, this.pose)

    this.scene = new Scene()
    this.scene.fog = new Fog(RENDER3D.haze.color, this.fogNear, this.fogFar)
    this.backdrop = paintBackdrop(this.pose)
    this.scene.background = this.backdrop

    // One fixed sun from the upper left, behind the camera.
    const sun = new DirectionalLight('#fff6e0', 2.3)
    sun.position.set(-0.55, 1, 0.75)
    this.scene.add(sun, new HemisphereLight('#ffffff', '#8fa0b8', 0.85))

    this.materials = { toon: createToonMaterial(), outline: createOutlineMaterial(), shadow: createShadowMaterial() }
    this.hazeEnd = { value: this.fogFar }
    this.track = new Track3D(this.materials, Math.min(8, this.renderer.capabilities.getMaxAnisotropy()), this.hazeEnd)
    this.scene.add(this.track.group)
    this.cars = new CarFactory(this.materials)
    this.player = this.cars.create()
    this.enemies = Array.from({ length: ENEMY.poolSize }, () => this.addCar())
    this.scene.add(this.player.group)
    this.effects = new CollisionEffects(this.materials, this.cars.wheel)
    this.scene.add(this.effects.group)
    // The Classic crash being shown; see trackCrash.
    this.wreck = null
    this.afterFrame = null
    // One colours object per traffic colour, so setLook can compare them.
    this.trafficColors = new Map(ENEMY.colors.map((body) => [body, { body }]))

    this.ball = new SphereGeometry(1, 10, 8)
    this.puffs = Array.from({ length: EFFECTS.exhaustPoolSize }, () => this.addFaded(COLORS.exhaust))
    this.streaks = Array.from({ length: EFFECTS.streakCount }, () => this.addFaded(COLORS.speedStreak))
    // Prepare every shader now: doing it at the first crash would stutter.
    this.renderer.compile(this.scene, this.camera)
  }

  addCar() {
    const car = this.cars.create()
    car.hide()
    this.scene.add(car.group)
    return car
  }

  addFaded(color) {
    const mesh = new Mesh(this.ball, new MeshBasicMaterial({ color, transparent: true, depthWrite: false }))
    mesh.visible = false
    this.scene.add(mesh)
    return mesh
  }

  resize(cssWidth, cssHeight, dpr) {
    this.size = { cssWidth, cssHeight, dpr }
    this.applySize()
  }

  applySize() {
    const { cssWidth, cssHeight, dpr } = this.size
    // Never blurrier than one pixel per CSS pixel.
    this.renderer.setPixelRatio(Math.max(Math.min(1, dpr), dpr * this.quality.scale))
    this.renderer.setSize(cssWidth, cssHeight, false)
  }

  render(engine, alpha, ctx) {
    if (!this.size) return
    const { state, crash } = engine
    const elapsed = this.measure(state === GAME_STATE.running)
    this.trackCrash(engine, Math.min(elapsed, 100) / 1000)
    const animate = !engine.reducedMotion && state !== GAME_STATE.ready
    const distance = engine.road.renderDistance(alpha)
    const speed = engine.speedFraction

    // Pull back a little at speed.
    const pull = animate ? RENDER3D.camera.speedPullBack * speed : 0
    const shaking = crash && !engine.reducedMotion && state === GAME_STATE.crashing
    this.placeCamera(pull, shaking ? shakeOffset(crash.time) : null)
    if (this.wreck && !engine.reducedMotion) this.moveInOnCrash()
    this.track.update(distance)
    this.placeCars(engine, alpha, distance, animate, speed)
    this.placePuffs(engine.exhaust, animate)
    const intensity = (speed - EFFECTS.streakFromSpeed) / (1 - EFFECTS.streakFromSpeed)
    this.placeStreaks(distance, animate && state === GAME_STATE.running ? intensity : 0)
    this.renderer.render(this.scene, this.camera)
    if (ctx) this.drawOverlay(ctx, engine.popups)
    this.keepWreckAlive(engine)
  }

  /**
   * Follows a Classic crash from the moment it appears in the engine. It
   * keeps its own time, because the engine stops at the game-over screen
   * and the wreck should still land and smoke behind it.
   */
  trackCrash(engine, dt) {
    const { crash } = engine
    if ((this.wreck?.crash ?? null) !== crash) {
      if (crash) this.beginWreck(engine)
      else {
        this.wreck = null
        this.player.loseWheel(-1)
        this.effects.clear()
      }
      dt = 0
    }
    const { wreck } = this
    if (!wreck) return
    const before = slowMotion(wreck.time)
    wreck.time += dt
    wreck.shown = engine.reducedMotion ? wreck.time : slowMotion(wreck.time)
    const step = engine.reducedMotion ? dt : wreck.shown - before
    if (!engine.reducedMotion && wreck.shown > wreck.nextPuff) {
      wreck.nextPuff += RENDER3D.collision.wreckPuffEvery
      const { x, z } = this.player.group.position
      this.effects.puff(x, 9, z)
    }
    this.effects.update(step, 0, this.camera)
  }

  beginWreck(engine) {
    const { crash, player } = engine
    const still = engine.reducedMotion
    // Straight into a car ahead: either way, but the same all through.
    const dir = pushDirection(player.x, crash.enemy.x, Math.random() < 0.5 ? -1 : 1)
    this.wreck = { crash, time: 0, shown: 0, dir, spin: Math.random(), tumble: Math.random(), nextPuff: 1 }
    this.effects.clear()
    const x = sceneX(crash.x)
    const z = sceneZ(crash.y)
    this.effects.burst('wreck', x, z, { dir, still })
    if (still) return
    const carX = sceneX(player.x)
    const middle = sceneZ(player.y) + player.height / 2
    this.effects.skid(carX, middle - 8, { width: 6.5, stays: true })
    // The front wheel on the side that was hit comes off.
    this.player.loseWheel(dir > 0 ? 0 : 1)
    this.effects.looseWheel(carX - dir * 7, middle - 8, -dir)
  }

  /** Nothing else asks for frames after the game-over screen appears. */
  keepWreckAlive(engine) {
    if (engine.state !== GAME_STATE.gameOver || !this.wreck || this.afterFrame !== null) return
    if (engine.reducedMotion && this.effects.idle) return
    this.afterFrame = requestAnimationFrame(() => {
      this.afterFrame = null
      if (engine.view === this) engine.render(1)
    })
  }

  /**
   * Lowers the resolution if frames come too slowly while driving.
   * Returns the milliseconds since the last frame.
   */
  measure(driving) {
    const now = performance.now()
    const elapsed = now - this.lastFrame
    this.lastFrame = now
    if (driving && this.quality.sample(elapsed)) this.applySize()
    return elapsed
  }

  /** `pull` draws the camera back along its line of sight. */
  placeCamera(pull, shake) {
    const { pose, camera } = this
    const [dx, dy] = shake ?? STILL
    camera.position.set(dx, pose.height + pull * Math.sin(pose.pitch) + dy, pose.z + pull * Math.cos(pose.pitch))
    this.backdrop.offset.y = 0
    this.scene.fog.near = this.fogNear + pull
    this.scene.fog.far = this.hazeEnd.value = this.fogFar + pull
  }

  /** Straight towards the crash, so it grows without moving on screen. */
  moveInOnCrash() {
    const { crash, time } = this.wreck
    const share = RENDER3D.collision.pushIn * pushIn(time, EFFECTS.crashDuration)
    crashPoint.set(sceneX(crash.x), 0, sceneZ(crash.y))
    const closer = share * this.camera.position.distanceTo(crashPoint)
    this.camera.updateMatrixWorld()
    const hazeBefore = this.project(WORLD.width / 2, RENDER3D.haze.fullY, 0).y
    this.camera.position.lerp(crashPoint, share)
    this.camera.updateMatrixWorld()
    // The painted sky and hills rise with the end of the road; otherwise
    // whatever is still in the haze would stand out against them.
    this.backdrop.offset.y = (this.project(WORLD.width / 2, RENDER3D.haze.fullY, 0).y - hazeBefore) / WORLD.height
    this.scene.fog.near -= closer
    this.scene.fog.far = this.hazeEnd.value = this.scene.fog.far - closer
  }

  placeCars(engine, alpha, distance, animate, speed) {
    const bobPhase = engine.elapsed * Math.PI * 2 * (MOTION.bobBaseHz + MOTION.bobSpeedHz * speed)
    const travel = distance * (1 - ENEMY.relativeSpeed)
    // With reduced motion the cars stay where they are.
    const wreck = engine.reducedMotion ? null : this.wreck
    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = engine.enemies[i]
      const car = this.enemies[i]
      if (!enemy?.active) {
        car.hide()
        continue
      }
      car.setLook(enemy.model, this.trafficColors.get(enemy.color) ?? this.trafficColors.get(ENEMY.colors[0]))
      const bob = animate ? Math.sin(bobPhase * 0.8 + i * 1.7) * MOTION.bobAmplitude : 0
      const hit = wreck?.crash.enemy === enemy
      car.place(enemy.x, enemy.renderY(alpha), travel + i * 5, { bob, pose: hit ? tumblePose(wreck.shown, -wreck.dir, wreck.tumble) : null })
    }

    const { player, state } = engine
    const crashed = state === GAME_STATE.crashing || state === GAME_STATE.gameOver
    const moving = animate && !crashed
    this.player.setLook(engine.racer.model, engine.racer.colors)
    this.player.place(player.renderX(alpha), player.y, distance, {
      bob: moving ? Math.sin(bobPhase) * MOTION.bobAmplitude : 0,
      lean: moving ? player.leanAmount() : 0,
      braking: engine.braking && !crashed,
      pose: wreck ? wreckPose(wreck.shown, wreck.dir, wreck.spin) : null,
    })
  }

  placePuffs(puffs, visible) {
    this.puffs.forEach((mesh, i) => {
      const puff = puffs[i]
      mesh.visible = visible && puff.active
      if (!mesh.visible) return
      const t = puff.age / EFFECTS.exhaustLife
      mesh.position.set(sceneX(puff.x), 2 + t * 4, sceneZ(puff.y) + 1)
      mesh.scale.setScalar(0.8 + t * 2.4)
      mesh.material.opacity = 0.6 * (1 - t)
    })
  }

  /** Wind streaks beside the lanes, at the 2D view's positions. */
  placeStreaks(distance, intensity) {
    const { streakSpacing } = EFFECTS
    const travel = distance * 1.6
    const first = Math.floor(travel / streakSpacing)
    const length = 10 + 16 * intensity
    this.streaks.forEach((mesh, i) => {
      mesh.visible = intensity > 0
      if (!mesh.visible) return
      const k = first - i
      const left = hash01(k * 13 + 5) < 0.5
      const x = left ? ROAD.left + 4 + hash01(k * 13 + 6) * 8 : ROAD.left + ROAD.width - 12 + hash01(k * 13 + 7) * 8
      mesh.position.set(sceneX(x), 6 + hash01(k * 13 + 8) * 10, sceneZ(travel - k * streakSpacing))
      mesh.scale.set(0.35, 0.35, length / 2)
      mesh.material.opacity = 0.4 * intensity
    })
  }

  /** Where a point above the ground appears on the overlay (world units). */
  project(worldX, worldY, height) {
    point.set(sceneX(worldX), height, sceneZ(worldY)).project(this.camera)
    return { x: ((point.x + 1) / 2) * WORLD.width, y: ((1 - point.y) / 2) * WORLD.height }
  }

  /** Runs a 2D effect drawn at (x, y) so it lands on that point in 3D. */
  drawAt(ctx, x, y, height, draw) {
    const p = this.project(x, y, height)
    ctx.save()
    ctx.translate(p.x - x, p.y - y)
    draw()
    ctx.restore()
  }

  drawOverlay(ctx, popups) {
    const busy = popups.some((popup) => popup.active)
    if (!busy && !this.overlayDirty) return
    ctx.clearRect(0, 0, WORLD.width, WORLD.height)
    this.overlayDirty = busy
    for (const popup of popups) if (popup.active) this.drawAt(ctx, popup.x, popup.y, 10, () => drawPopup(ctx, popup))
  }

  dispose() {
    if (this.afterFrame !== null) cancelAnimationFrame(this.afterFrame)
    this.effects.dispose()
    this.track.dispose()
    this.cars.dispose()
    this.ball.dispose()
    this.backdrop.dispose()
    for (const mesh of [...this.puffs, ...this.streaks]) mesh.material.dispose()
    this.materials.toon.gradientMap.dispose()
    this.materials.shadow.map.dispose()
    for (const material of Object.values(this.materials)) material.dispose()
    this.renderer.dispose()
  }
}

/**
 * Sky, clouds and hills behind the end of the road, painted as a picture
 * the size of the screen. It meets the ground in solid haze colour, which
 * is what hides traffic until it drives out of the mist.
 */
function paintBackdrop(pose) {
  const { width: W, height: H } = WORLD
  const mist = groundScreenY(RENDER3D.haze.fullY, pose) * H
  return paintTexture(W, H, 4, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, mist)
    sky.addColorStop(0, '#4db4f0')
    sky.addColorStop(1, '#bfe8fb')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, H)

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
    for (const [x, y, s] of [[64, 0.24, 1], [118, 0.38, 0.8], [172, 0.2, 0.9], [18, 0.45, 0.7]]) {
      ctx.beginPath()
      for (const [dx, dy, r] of [[-7, 1, 4], [0, -1.5, 6], [7, 1, 4.5]]) {
        ctx.moveTo(x + (dx + r) * s, mist * y + dy * s)
        ctx.arc(x + dx * s, mist * y + dy * s, r * s, 0, Math.PI * 2)
      }
      ctx.fill()
    }

    const hills = (base, height, color, phase) => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(0, H)
      for (let x = 0; x <= W; x += 2) ctx.lineTo(x, base - height * (0.55 + 0.3 * Math.sin(x / 19 + phase) + 0.15 * Math.sin(x / 8 + phase * 2)))
      ctx.lineTo(W, H)
      ctx.fill()
    }
    hills(mist - 12, 26, '#8fcdb4', 0.6)
    hills(mist - 9, 15, '#7cc68d', 2.9)

    const haze = ctx.createLinearGradient(0, mist - 26, 0, mist - 10)
    haze.addColorStop(0, `${RENDER3D.haze.color}00`)
    haze.addColorStop(1, RENDER3D.haze.color)
    ctx.fillStyle = haze
    ctx.fillRect(0, mist - 26, W, H)
  })
}
