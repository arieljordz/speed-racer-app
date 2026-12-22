import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, Vector3 } from 'three'
import { COLORS, MOTION } from '../config/gameConfig.js'
import { CAR_BOX, CAR_MODELS } from '../render/sprites.js'
import { sceneX, sceneZ } from './camera.js'
import { WHEEL, buildCar, buildWheel, carPalette, roofHeight } from './carShapes.js'
import { clearance } from './crashMotion.js'
import { painted } from './PartBuilder.js'

const DEG = Math.PI / 180
const middle = new Vector3()

/** Geometries and materials shared by every car in a scene. */
export class CarFactory {
  constructor({ toon, outline, shadow }) {
    this.toon = toon
    this.outline = outline
    this.shadow = shadow
    this.models = new Map()
    this.paints = new Map()
    this.wheel = painted(buildWheel())
    this.ground = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    this.lamp = new SphereGeometry(1, 10, 8)
    this.lampMaterial = new MeshBasicMaterial({ color: COLORS.brakeLight })
    // Racers who cannot be hit for a moment blink see-through.
    this.ghost = toon.clone()
    this.ghost.transparent = true
    this.ghost.opacity = 0.45
    this.glowMaterial = new MeshBasicMaterial({ color: COLORS.brakeLight, transparent: true, opacity: 0.35, depthWrite: false })
  }

  geometry(model, colors) {
    const key = `${model}|${colors.body}|${colors.stripe}|${colors.accent}|${colors.patch}`
    let geometry = this.paints.get(key)
    if (!geometry) {
      if (!this.models.has(model)) this.models.set(model, buildCar(model))
      geometry = painted(this.models.get(model), carPalette(colors))
      this.paints.set(key, geometry)
    }
    return geometry
  }

  create() {
    return new Car3D(this)
  }

  dispose() {
    for (const geometry of [...this.paints.values(), ...this.models.values(), this.wheel, this.ground, this.lamp]) geometry.dispose()
    this.lampMaterial.dispose()
    this.ghost.dispose()
    this.glowMaterial.dispose()
  }
}

/** One car: body, outline, four turning wheels, a shadow and brake lights. */
export class Car3D {
  constructor(factory) {
    this.factory = factory
    this.group = new Group()
    // Everything but the shadow; a collision throws it about.
    this.frame = new Group()
    // The chassis leans and bobs; the wheels and shadow stay on the road.
    this.chassis = new Group()
    this.body = new Mesh(undefined, factory.toon)
    this.rim = new Mesh(undefined, factory.outline)
    this.chassis.add(this.body, this.rim)
    this.shadow = new Mesh(factory.ground, factory.shadow)
    this.shadow.scale.set(CAR_BOX.width * 1.45, 1, CAR_BOX.height * 1.3)
    this.shadow.position.set(1.8, 0.15, 1.2)
    this.wheels = Array.from({ length: 4 }, () => new Mesh(factory.wheel, factory.toon))
    this.brakes = new Group()
    this.brakes.visible = false
    this.brakeLamps = [-1, 1].map((side) => {
      const lamp = new Mesh(factory.lamp, factory.lampMaterial)
      const glow = new Mesh(factory.lamp, factory.glowMaterial)
      lamp.scale.set(1.8, 1.1, 0.7)
      glow.scale.set(3.6, 2.6, 2)
      const pair = new Group()
      pair.add(lamp, glow)
      pair.userData.side = side
      this.brakes.add(pair)
      return pair
    })
    this.chassis.add(this.brakes)
    this.frame.add(...this.wheels, this.chassis)
    this.group.add(this.shadow, this.frame)
    this.model = null
    this.colors = null
  }

  /** Changes the model or paint; cheap when nothing changed. */
  setLook(model, colors) {
    if (this.model === model && this.colors === colors) return
    this.model = model
    this.colors = colors
    const { bodyW } = CAR_MODELS[model] ?? CAR_MODELS.sedan
    this.body.geometry = this.rim.geometry = this.factory.geometry(model, colors)
    this.wheels.forEach((wheel, i) => {
      const side = i % 2 === 0 ? -1 : 1
      wheel.position.set(side * (bodyW / 2 - 0.1), WHEEL.radius, WHEEL.z[i >> 1])
    })
    for (const pair of this.brakeLamps) pair.position.set(pair.userData.side * (bodyW / 2 - 2.6), 4.7, 16)
  }

  setGhost(ghost) {
    const material = ghost ? this.factory.ghost : this.factory.toon
    this.body.material = material
    for (const wheel of this.wheels) wheel.material = material
    this.rim.visible = !ghost
  }

  /** Takes one wheel off (its index), or puts them all back (-1). */
  loseWheel(index) {
    this.wheels.forEach((wheel, i) => (wheel.visible = i !== index))
  }

  /** Throws the car about its middle, never through the road. */
  applyPose({ x, y, z, yaw, pitch, roll }) {
    const { group, frame } = this
    const half = roofHeight(this.model) / 2
    const width = (CAR_MODELS[this.model] ?? CAR_MODELS.sedan).bodyW / 2
    group.position.x += x
    group.position.z += z
    group.rotation.y += yaw
    frame.rotation.set(pitch, 0, roll)
    // Turning is about the road under the car; shift it to the middle.
    middle.set(0, half, 0).applyEuler(frame.rotation)
    frame.position.set(-middle.x, half - middle.y + y + clearance(pitch, roll, width, half, CAR_BOX.height / 2), -middle.z)
  }

  /**
   * @param {number} x     world x of the car's centre
   * @param {number} y     world y of its front (top) edge
   * @param {number} travel road distance its wheels have rolled
   * `pose` (crashMotion.js) throws it about in a collision.
   */
  place(x, y, travel, { bob = 0, lean = 0, braking = false, pose = null } = {}) {
    this.group.visible = true
    this.group.position.set(sceneX(x), 0, sceneZ(y) + CAR_BOX.height / 2)
    // Turn into the lane change and roll towards the outside of it.
    this.group.rotation.y = -lean * MOTION.leanDegrees * DEG
    this.chassis.rotation.z = lean * MOTION.leanDegrees * DEG
    this.chassis.position.y = bob
    this.brakes.visible = braking
    const roll = -(travel / WHEEL.radius) % (Math.PI * 2)
    for (const wheel of this.wheels) wheel.rotation.x = roll
    if (pose) this.applyPose(pose)
    else {
      this.frame.position.set(0, 0, 0)
      this.frame.rotation.set(0, 0, 0)
    }
  }

  hide() {
    this.group.visible = false
  }
}
