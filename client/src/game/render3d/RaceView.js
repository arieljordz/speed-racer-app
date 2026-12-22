import { Mesh, MeshBasicMaterial, PlaneGeometry } from 'three'
import { COLORS, DIFFICULTY, ENEMY, RENDER3D, ROAD, WORLD } from '../config/gameConfig.js'
import { getRacer } from '../config/racers.js'
import { FINISH_UNITS, PLAYER_Y, RACE_RULES, laneX } from '../multiplayer/raceSim.js'
import { drawCrash } from '../render/effects.js'
import { ENEMY_MODELS } from '../render/sprites.js'
import { sceneZ } from './camera.js'
import { paintTexture } from './materials.js'
import { SceneView } from './SceneView.js'

const FINISH_CELL = 5
const FINISH_DEPTH = FINISH_CELL * 2
// Names float ahead of the nose, clear of the roof number.
const LABEL_HEIGHT = 12
// How quickly the camera follows a change of speed (a crash stops the car
// dead, and the picture should not jump with it). Milliseconds.
const PULL_EASE_MS = 300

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

  render(engine, alpha, ctx) {
    if (!this.size) return
    const { race } = engine
    const elapsed = this.measure(Boolean(race))
    const frame = engine.raceFrame()
    const speed = frame ? (frame.state.speed - DIFFICULTY.startSpeed) / (DIFFICULTY.maxSpeed - DIFFICULTY.startSpeed) : 0
    const target = engine.reducedMotion ? 0 : Math.min(1, Math.max(0, speed))
    this.speedShown += (target - this.speedShown) * (1 - Math.exp(-Math.min(elapsed, 250) / PULL_EASE_MS))

    this.placeCamera(RENDER3D.camera.speedPullBack * this.speedShown, engine.currentShake())
    this.track.update(engine.road.distance)
    if (frame) this.placeRace(engine, frame)
    else this.hideRace()
    this.renderer.render(this.scene, this.camera)
    if (ctx) this.drawRaceOverlay(ctx, engine, frame)
  }

  hideRace() {
    this.player.hide()
    this.finish.visible = false
    for (const car of [...this.enemies, ...this.rivals.values()]) car.hide()
  }

  placeRace(engine, { state, distance, lead }) {
    const { race } = engine
    const travel = distance * (1 - ENEMY.relativeSpeed)
    const enemyLead = lead * RACE_RULES.relativeSpeed
    while (this.enemies.length < state.enemies.length) this.enemies.push(this.addCar())
    this.enemies.forEach((car, i) => {
      const enemy = state.enemies[i]
      if (!enemy) {
        car.hide()
        return
      }
      car.setLook(ENEMY_MODELS[enemy.model % ENEMY_MODELS.length], this.trafficColors.get(ENEMY.colors[enemy.color % ENEMY.colors.length]))
      car.place(laneX(enemy.lane), enemy.y + enemyLead, travel + enemy.id * 5)
    })

    for (const car of this.rivals.values()) car.hide()
    for (const rival of engine.placeRivals(distance)) {
      if (rival.offScreen) continue
      let car = this.rivals.get(rival.id)
      if (!car) this.rivals.set(rival.id, (car = this.addCar()))
      car.setLook(rival.racer.model, rival.racer.colors)
      car.setGhost(rival.blink)
      car.place(rival.x, rival.y, rival.distance)
    }

    const racer = race.entrants.get(race.selfId)?.racer ?? getRacer()
    this.player.setLook(racer.model, racer.colors)
    this.player.setGhost(engine.ownBlink(state))
    this.player.place(state.x, PLAYER_Y, distance, {
      lean: engine.reducedMotion || !state.sliding ? 0 : engine.leanOf(state),
      braking: engine.showsBrakes(state),
    })

    const finishY = PLAYER_Y - (FINISH_UNITS - distance)
    this.finish.visible = finishY > -FINISH_DEPTH && finishY < WORLD.height + 40
    this.finish.position.z = sceneZ(finishY) + FINISH_DEPTH / 2
  }

  /** Names, off-screen markers, bump sparks and the crash burst. */
  drawRaceOverlay(ctx, engine, frame) {
    ctx.clearRect(0, 0, WORLD.width, WORLD.height)
    if (!frame) return
    engine.drawRivalLabels(ctx, (rival) => {
      if (!rival.offScreen) return this.project(rival.x, rival.y - 1, LABEL_HEIGHT)
      // Ahead: where the road leaves the haze. Behind: the bottom edge.
      const edge = this.project(rival.x, rival.ahead ? 0 : WORLD.height, 0)
      return { x: edge.x, y: rival.ahead ? edge.y : WORLD.height - 4 }
    })
    engine.drawBumps(ctx, frame.distance, (x, y, draw) => this.drawAt(ctx, x, y, 8, draw))
    const crash = engine.crashFrame()
    if (crash) this.drawAt(ctx, crash.x, crash.y, 8, () => drawCrash(ctx, crash.x, crash.y, crash.progress, crash.time))
  }

  dispose() {
    this.finish.geometry.dispose()
    this.finish.material.map.dispose()
    this.finish.material.dispose()
    super.dispose()
  }
}
