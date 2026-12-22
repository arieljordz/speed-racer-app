import { Mesh, MeshBasicMaterial, PlaneGeometry } from 'three'
import { COLORS, DIFFICULTY, ENEMY, RENDER3D, ROAD, WORLD } from '../config/gameConfig.js'
import { getRacer } from '../config/racers.js'
import { FINISH_UNITS, PLAYER_Y, RACE_RULES, laneX } from '../multiplayer/raceSim.js'
import { ENEMY_MODELS } from '../render/sprites.js'
import { sceneX, sceneZ } from './camera.js'
import { hopPose, joltPose, knockedOffPose, pushDirection } from './crashMotion.js'
import { paintTexture } from './materials.js'
import { SceneView } from './SceneView.js'

const FINISH_CELL = 5
const FINISH_DEPTH = FINISH_CELL * 2
// Names float ahead of the nose, clear of the roof number.
const LABEL_HEIGHT = 12
// How quickly the camera follows a change of speed (a crash stops the car
// dead, and the picture should not jump with it). Milliseconds.
const PULL_EASE_MS = 300
// Collisions older than this were over before this view could show them
// (for example it has just taken over from the 2D view).
const FRESH_MS = 250
// Traffic flying off the road at once.
const FLYING_CARS = 2

/**
 * Draws a MultiplayerEngine in 3D: the Classic scene plus rivals, their
 * names, the finish line and bumps. Like SceneView it only reads the
 * engine, which works out where everyone is for both renderers.
 */
export class RaceView extends SceneView {
  constructor(canvas) {
    super(canvas)
    this.rivals = new Map()
    this.speedShown = 0
    this.finish = this.addFinishLine()
    this.flying = Array.from({ length: FLYING_CARS }, () => ({ car: this.addCar(), time: Infinity }))
    this.nextFlying = 0
    this.resetCollisions(null)
  }

  addFinishLine() {
    const texture = paintTexture(ROAD.width, FINISH_DEPTH, 4, (ctx) => {
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col * FINISH_CELL < ROAD.width; col++) {
          ctx.fillStyle = (row + col) % 2 === 0 ? '#ffffff' : COLORS.outline
          ctx.fillRect(col * FINISH_CELL, row * FINISH_CELL, FINISH_CELL, FINISH_CELL)
        }
      }
    })
    texture.anisotropy = 4
    const mesh = new Mesh(new PlaneGeometry(ROAD.width, FINISH_DEPTH).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: texture }))
    mesh.position.y = 0.1
    mesh.visible = false
    this.scene.add(mesh)
    return mesh
  }

  resetCollisions(race) {
    this.shownRace = race
    this.shownCrash = race?.crash ?? null
    this.shownBumps = new WeakSet()
    this.shownRivalCrashes = new Map()
    // Racer id -> { pose, dir, time }: the hop or jolt it is doing now.
    this.reactions = new Map()
    // Traffic as last drawn. The car we hit is gone from the race by the
    // time we hear of the crash.
    this.lastTraffic = []
    this.lastDistance = null
    for (const flight of this.flying) flight.time = Infinity
    this.effects.clear()
  }

  render(engine, alpha, ctx) {
    if (!this.size) return
    const { race } = engine
    const elapsed = this.measure(Boolean(race))
    const frame = engine.raceFrame()
    if (this.shownRace !== race) this.resetCollisions(race)
    const speed = frame ? (frame.state.speed - DIFFICULTY.startSpeed) / (DIFFICULTY.maxSpeed - DIFFICULTY.startSpeed) : 0
    const target = engine.reducedMotion ? 0 : Math.min(1, Math.max(0, speed))
    this.speedShown += (target - this.speedShown) * (1 - Math.exp(-Math.min(elapsed, 250) / PULL_EASE_MS))

    this.placeCamera(RENDER3D.camera.speedPullBack * this.speedShown, engine.currentShake())
    this.track.update(engine.road.distance)
    if (frame) this.placeRace(engine, frame, Math.min(elapsed, 100) / 1000)
    else this.hideRace()
    this.renderer.render(this.scene, this.camera)
    if (ctx) this.drawRaceOverlay(ctx, engine, frame)
  }

  hideRace() {
    this.player.hide()
    this.finish.visible = false
    for (const car of [...this.enemies, ...this.rivals.values(), ...this.flying.map((f) => f.car)]) car.hide()
  }

  /** Starts the effects of any collision not shown yet. */
  startCollisions(engine, state, distance, rivals) {
    const { race, reducedMotion: still } = engine
    const now = performance.now()
    const fresh = (at) => now - at < FRESH_MS

    if (race.crash && race.crash !== this.shownCrash && fresh(race.crash.startedAt)) {
      const hit = this.lastTraffic.find((e) => !state.enemies.some((other) => other.id === e.id) && e.y > 0 && e.y < WORLD.height)
      const towardsEdge = state.x < WORLD.width / 2 ? 1 : -1
      const dir = hit ? pushDirection(state.x, laneX(hit.lane), towardsEdge) : towardsEdge
      const z = sceneZ(PLAYER_Y)
      this.effects.burst('crash', sceneX(state.x), z, { dir, still })
      if (!still) {
        this.effects.skid(sceneX(state.x), z + 8, { width: 6.5 })
        this.react(race.selfId, hopPose, dir)
        if (hit) this.launch(hit, -dir, distance)
      }
    }
    this.shownCrash = race.crash

    for (const rival of rivals) {
      const seen = this.shownRivalCrashes.get(rival.id) ?? null
      if (rival.crashedAt === seen) continue
      this.shownRivalCrashes.set(rival.id, rival.crashedAt)
      if (rival.offScreen || !fresh(rival.crashedAt)) continue
      const dir = Math.random() < 0.5 ? -1 : 1
      this.effects.burst('rival', sceneX(rival.x), sceneZ(rival.y), { dir, still })
      if (!still) this.react(rival.id, hopPose, dir)
    }

    for (const bump of race.bumps) {
      if (this.shownBumps.has(bump)) continue
      this.shownBumps.add(bump)
      const a = engine.racerScreenPos(bump.a, distance)
      if (!a || !fresh(bump.startedAt)) continue
      const b = bump.b ? engine.racerScreenPos(bump.b, distance) : null
      const y = b ? (a.y + b.y) / 2 : a.y
      if (y < -20 || y > WORLD.height + 20) continue
      this.effects.burst('bump', sceneX(b ? (a.x + b.x) / 2 : a.x), sceneZ(y), { still })
      if (still) continue
      const dir = b ? pushDirection(a.x, b.x, 1) : 1
      this.react(bump.a, joltPose, dir)
      if (b) this.react(bump.b, joltPose, -dir)
    }
  }

  react(id, pose, dir) {
    this.reactions.set(id, { pose, dir, time: 0 })
  }

  reactionPose(id) {
    const reaction = this.reactions.get(id)
    return reaction ? reaction.pose(reaction.time, reaction.dir) : null
  }

  /** Sends the traffic car we hit off the road. */
  launch(enemy, dir, distance) {
    const flight = this.flying[this.nextFlying]
    this.nextFlying = (this.nextFlying + 1) % this.flying.length
    Object.assign(flight, { time: 0, dir, x: laneX(enemy.lane), y: enemy.y, distance })
    this.dressTraffic(flight.car, enemy)
  }

  dressTraffic(car, enemy) {
    car.setLook(ENEMY_MODELS[enemy.model % ENEMY_MODELS.length], this.trafficColors.get(ENEMY.colors[enemy.color % ENEMY.colors.length]))
  }

  moveCollisions(dt, distance) {
    for (const reaction of this.reactions.values()) reaction.time += dt
    for (const flight of this.flying) {
      flight.time += dt
      const pose = flight.time < Infinity ? knockedOffPose(flight.time, flight.dir) : null
      if (pose) flight.car.place(flight.x, flight.y + distance - flight.distance, distance, { pose })
      else flight.car.hide()
    }
    this.effects.update(dt, this.lastDistance === null ? 0 : distance - this.lastDistance, this.camera)
    this.lastDistance = distance
  }

  placeRace(engine, { state, distance, lead }, dt) {
    const { race } = engine
    const rivals = engine.placeRivals(distance)
    this.startCollisions(engine, state, distance, rivals)
    this.moveCollisions(dt, distance)
    const travel = distance * (1 - ENEMY.relativeSpeed)
    const enemyLead = lead * RACE_RULES.relativeSpeed
    while (this.enemies.length < state.enemies.length) this.enemies.push(this.addCar())
    this.enemies.forEach((car, i) => {
      const enemy = state.enemies[i]
      if (!enemy) {
        car.hide()
        return
      }
      this.dressTraffic(car, enemy)
      car.place(laneX(enemy.lane), enemy.y + enemyLead, travel + enemy.id * 5)
    })
    this.lastTraffic.length = 0
    this.lastTraffic.push(...state.enemies)

    for (const car of this.rivals.values()) car.hide()
    for (const rival of rivals) {
      if (rival.offScreen) continue
      let car = this.rivals.get(rival.id)
      if (!car) this.rivals.set(rival.id, (car = this.addCar()))
      car.setLook(rival.racer.model, rival.racer.colors)
      car.setGhost(rival.blink)
      car.place(rival.x, rival.y, rival.distance, { pose: this.reactionPose(rival.id) })
    }

    const racer = race.entrants.get(race.selfId)?.racer ?? getRacer()
    this.player.setLook(racer.model, racer.colors)
    this.player.setGhost(engine.ownBlink(state))
    this.player.place(state.x, PLAYER_Y, distance, {
      lean: engine.reducedMotion || !state.sliding ? 0 : engine.leanOf(state),
      braking: engine.showsBrakes(state),
      pose: this.reactionPose(race.selfId),
    })

    const finishY = PLAYER_Y - (FINISH_UNITS - distance)
    this.finish.visible = finishY > -FINISH_DEPTH && finishY < WORLD.height + 40
    this.finish.position.z = sceneZ(finishY) + FINISH_DEPTH / 2
  }

  /** Names and off-screen markers. */
  drawRaceOverlay(ctx, engine, frame) {
    ctx.clearRect(0, 0, WORLD.width, WORLD.height)
    if (!frame) return
    engine.drawRivalLabels(ctx, (rival) => {
      if (!rival.offScreen) return this.project(rival.x, rival.y - 1, LABEL_HEIGHT)
      // Ahead: where the road leaves the haze. Behind: the bottom edge.
      const edge = this.project(rival.x, rival.ahead ? 0 : WORLD.height, 0)
      return { x: edge.x, y: rival.ahead ? edge.y : WORLD.height - 4 }
    })
  }

  dispose() {
    this.finish.geometry.dispose()
    this.finish.material.map.dispose()
    this.finish.material.dispose()
    super.dispose()
  }
}
