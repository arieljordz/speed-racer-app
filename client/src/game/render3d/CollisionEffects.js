import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Shape,
  SphereGeometry,
  Vector3,
} from 'three'
import { COLORS, RENDER3D } from '../config/gameConfig.js'
import { WHEEL } from './carShapes.js'

const GRAVITY = 190
const STAR_TIME = 0.6
const FLASH_TIME = 0.16
const SKID_TIME = 4
const WHEEL_TIME = 2.6
const HIDDEN = new Matrix4().makeScale(0, 0, 0)

const matrix = new Matrix4()
const position = new Vector3()
const rotation = new Quaternion()
const euler = new Euler()
const scale = new Vector3()

/**
 * A fixed number of small things drawn in one go. Nothing is created
 * during a race: starting one more than fit takes over the oldest.
 */
class Pool {
  constructor(size, meshes, place) {
    this.meshes = meshes
    this.place = place
    this.items = Array.from({ length: size }, () => ({ active: false }))
    this.next = 0
    this.active = 0
    // The outline copy shares the positions of the mesh it surrounds.
    for (const mesh of meshes) {
      mesh.instanceMatrix = meshes[0].instanceMatrix
      mesh.frustumCulled = false
      mesh.visible = false
    }
    this.clear()
  }

  start(values) {
    const item = this.items[this.next]
    this.next = (this.next + 1) % this.items.length
    Object.assign(item, { active: true, age: 0 }, values)
  }

  update(dt, scrolled) {
    this.active = 0
    this.items.forEach((item, i) => {
      if (!item.active) return
      item.age += dt
      if (item.age >= item.life) {
        item.active = false
        this.meshes[0].setMatrixAt(i, HIDDEN)
        return
      }
      this.active++
      move(item, dt)
      // Left behind on the road as the race drives on.
      item.z += scrolled
      this.place(item, item.age / item.life)
      this.meshes[0].setMatrixAt(i, matrix.compose(position, rotation, scale))
    })
    for (const mesh of this.meshes) mesh.visible = this.active > 0
    this.meshes[0].instanceMatrix.needsUpdate = true
  }

  clear() {
    this.active = 0
    this.items.forEach((item, i) => {
      item.active = false
      this.meshes[0].setMatrixAt(i, HIDDEN)
    })
    for (const mesh of this.meshes) mesh.visible = false
  }
}

function move(item, dt) {
  item.vy -= (item.gravity ?? 0) * dt
  const drag = Math.exp(-(item.drag ?? 0) * dt)
  item.vx *= drag
  item.vz *= drag
  item.x += item.vx * dt
  item.y += item.vy * dt
  item.z += item.vz * dt
  const floor = item.floor ?? 0
  if (item.gravity && item.y < floor) {
    item.y = floor
    item.vy = Math.abs(item.vy) * 0.45
    item.vx *= 0.7
    item.vz *= 0.7
    item.spin *= 0.6
  }
}

/**
 * The outline material pushes each point out along outlineNormal by a fixed
 * width, before the instance is scaled up; `thin` allows for that.
 */
function outlined(geometry, thin) {
  const normals = geometry.getAttribute('normal').clone()
  for (let i = 0; i < normals.array.length; i++) normals.array[i] *= thin
  geometry.setAttribute('outlineNormal', normals)
  return geometry
}

function starGeometry(points, inner) {
  const shape = new Shape()
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? 1 : inner
    const a = (i * Math.PI) / points
    shape.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  shape.closePath()
  return new ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: false }).translate(0, 0, -0.12)
}

/**
 * Bursts, smoke, sparks, bolts, a loose wheel and skid marks for crashes
 * and bumps. Positions are in scene units. What each kind of collision
 * throws out is set in RENDER3D.collision.
 */
export class CollisionEffects {
  constructor({ toon, outline }, wheelGeometry, random = Math.random) {
    this.random = random
    this.group = new Group()
    this.sinceFlash = Infinity
    this.owned = []
    const own = (thing) => (this.owned.push(thing), thing)
    const toonIn = (color) => {
      const material = own(toon.clone())
      material.vertexColors = false
      material.color = new Color(color)
      return material
    }
    const { pools } = RENDER3D.collision
    const instanced = (geometry, material, count) => {
      const mesh = new InstancedMesh(geometry, material, count)
      this.group.add(mesh)
      return own(mesh)
    }

    const puff = own(outlined(new IcosahedronGeometry(1, 3), 0.24))
    this.smoke = new Pool(
      pools.smoke,
      [instanced(puff, toonIn(COLORS.crashSmoke), pools.smoke), instanced(puff, outline, pools.smoke)],
      (item, t) => {
        position.set(item.x, item.y, item.z)
        rotation.identity()
        // Swells, then shrinks away; no fading, so it stays solid cartoon.
        scale.setScalar(item.size * Math.min(1, t * 6) * (0.7 + 0.6 * t) * (t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1))
      },
    )

    const spark = own(new BoxGeometry(1, 1, 1))
    const heading = new Vector3()
    const ahead = new Vector3(0, 0, 1)
    this.sparks = new Pool(
      pools.sparks,
      [instanced(spark, own(new MeshBasicMaterial({ color: COLORS.crashInner })), pools.sparks)],
      (item, t) => {
        position.set(item.x, item.y, item.z)
        heading.set(item.vx, item.vy, item.vz).normalize()
        rotation.setFromUnitVectors(ahead, heading)
        const left = 1 - t
        scale.set(0.8 * left, 0.8 * left, item.size * left)
      },
    )

    const bolt = own(outlined(new CylinderGeometry(1, 1, 1.1, 6), 0.6))
    this.bolts = new Pool(
      pools.bolts,
      [instanced(bolt, toonIn(COLORS.crashBolt), pools.bolts), instanced(bolt, outline, pools.bolts)],
      (item, t) => {
        position.set(item.x, item.y, item.z)
        item.angle += item.spin * 0.016
        rotation.setFromEuler(euler.set(item.angle, item.angle * 0.7, 0))
        scale.setScalar(item.size * (t > 0.8 ? (1 - t) / 0.2 : 1))
      },
    )

    const star = own(starGeometry(8, 0.55))
    const small = own(starGeometry(6, 0.45))
    const paints = {
      outline: own(new MeshBasicMaterial({ color: COLORS.outline })),
      outer: toonIn(COLORS.crashOuter),
      inner: toonIn(COLORS.crashInner),
      white: toonIn(COLORS.bumpFlash),
    }
    const ball = own(new SphereGeometry(1, 16, 12))
    this.stars = Array.from({ length: pools.stars }, () => {
      const group = new Group()
      const rim = new Mesh(star, paints.outline)
      const outer = new Mesh(star, paints.outer)
      const inner = new Mesh(star, paints.inner)
      rim.scale.set(1.13, 1.13, 0.6)
      inner.scale.setScalar(0.55)
      inner.position.z = 0.12
      inner.rotation.z = 0.2
      group.add(rim, outer, inner)
      const flash = new Mesh(ball, own(new MeshBasicMaterial({ color: '#fff6d8', transparent: true, depthWrite: false })))
      group.visible = flash.visible = false
      this.group.add(group, flash)
      return { group, rim, outer, flash, active: false, flashing: false, age: 0, size: 0, still: false }
    })
    this.starShapes = { star, small, paints }
    this.nextStar = 0

    const strip = own(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5))
    this.skids = Array.from({ length: pools.skids }, () => {
      const mesh = new Mesh(strip, own(new MeshBasicMaterial({ color: '#1b1e26', transparent: true, depthWrite: false })))
      mesh.visible = false
      this.group.add(mesh)
      return { mesh, age: Infinity, length: 0, stays: false }
    })
    this.nextSkid = 0

    this.wheel = { mesh: new Mesh(wheelGeometry, toon), active: false, age: 0 }
    this.wheel.mesh.visible = false
    this.group.add(this.wheel.mesh)
  }

  /** True when nothing is moving any more (skid marks may remain). */
  get idle() {
    return !this.wheel.active && this.stars.every((s) => !s.active) && this.smoke.active + this.sparks.active + this.bolts.active === 0
  }

  between(low, high) {
    return low + this.random() * (high - low)
  }

  /**
   * A collision at (x, z). `kind` is a key of RENDER3D.collision.kinds and
   * `dir` the side most debris flies to. With `still` (reduced motion) it
   * is only a burst and a little smoke.
   */
  burst(kind, x, z, { dir = 0, still = false } = {}) {
    const amounts = RENDER3D.collision.kinds[kind]
    this.startStar(kind === 'bump', x, z, amounts.star, still)
    for (let i = 0; i < (still ? Math.min(3, amounts.smoke) : amounts.smoke); i++) {
      this.smoke.start({
        x: x + this.between(-7, 7),
        y: this.between(3, 8),
        z: z + this.between(-6, 6),
        vx: still ? 0 : this.between(-20, 20) + dir * 6,
        vy: still ? 5 : this.between(9, 24),
        vz: still ? 0 : this.between(-14, 14),
        drag: 1.8,
        size: this.between(4, 7) * (kind === 'wreck' ? 1.15 : 0.9),
        life: this.between(0.8, 1.5),
      })
    }
    if (still) return
    for (let i = 0; i < amounts.sparks; i++) {
      const angle = this.random() * Math.PI * 2
      const speed = this.between(60, 130)
      this.sparks.start({
        x,
        y: 7,
        z,
        // A bump is side against side, so its sparks fly along the gap.
        vx: Math.cos(angle) * speed * (kind === 'bump' ? 0.6 : 1),
        vy: this.between(20, 75),
        vz: Math.sin(angle) * speed,
        gravity: GRAVITY,
        spin: 0,
        size: this.between(4, 7),
        life: this.between(0.25, 0.5),
      })
    }
    for (let i = 0; i < amounts.bolts; i++) {
      this.bolts.start({
        x,
        y: 8,
        z,
        vx: this.between(-55, 55) + dir * 18,
        vy: this.between(50, 95),
        vz: this.between(-60, 35),
        gravity: GRAVITY,
        floor: 0.9,
        angle: this.random() * 6,
        spin: this.between(6, 16),
        size: this.between(0.9, 1.5),
        life: this.between(1.1, 1.8),
      })
    }
  }

  startStar(isBump, x, z, size, still) {
    const star = this.stars[this.nextStar]
    this.nextStar = (this.nextStar + 1) % this.stars.length
    const { star: big, small, paints } = this.starShapes
    for (const child of star.group.children) child.geometry = isBump ? small : big
    star.outer.material = isBump ? paints.white : paints.outer
    Object.assign(star, { active: true, age: 0, size, still, spin: this.random() < 0.5 ? -1 : 1 })
    // Above the roofs, so neither car hides it.
    star.group.position.set(x, 19, z)
    star.flash.position.copy(star.group.position)
    // One soft flash per collision, and never several in quick succession:
    // rapid flashing can harm people with photosensitive epilepsy.
    star.flashing = !still && this.sinceFlash >= RENDER3D.collision.flashGap
    if (star.flashing) this.sinceFlash = 0
  }

  /** One slow puff, from the wreck after a Classic crash. */
  puff(x, y, z) {
    this.smoke.start({ x: x + this.between(-2, 2), y, z, vx: this.between(-2, 4), vy: 13, vz: -2, size: this.between(2.6, 4), life: 1.9 })
  }

  /** Two tyre marks behind a car. `stays` keeps them (the road has stopped). */
  skid(x, z, { width, stays = false }) {
    for (const side of [-1, 1]) {
      const skid = this.skids[this.nextSkid]
      this.nextSkid = (this.nextSkid + 1) % this.skids.length
      Object.assign(skid, { age: 0, stays, length: this.between(26, 34) })
      skid.mesh.position.set(x + side * width, 0.12, z)
      skid.mesh.rotation.y = this.between(-0.05, 0.05)
    }
  }

  looseWheel(x, z, dir) {
    Object.assign(this.wheel, {
      active: true,
      age: 0,
      x,
      y: 8,
      z,
      vx: dir * this.between(28, 44),
      vy: this.between(75, 95),
      vz: this.between(-60, -30),
      gravity: GRAVITY,
      drag: 0.5,
      floor: WHEEL.radius,
      spin: 14,
      angle: 0,
    })
  }

  /**
   * @param {number} dt       seconds
   * @param {number} scrolled how far the road moved since the last frame
   * @param {import('three').Camera} camera
   */
  update(dt, scrolled, camera) {
    this.sinceFlash += dt
    this.smoke.update(dt, scrolled)
    this.sparks.update(dt, scrolled)
    this.bolts.update(dt, scrolled)
    for (const star of this.stars) if (star.active) this.updateStar(star, dt, camera)
    for (const skid of this.skids) {
      skid.age += dt
      const mesh = skid.mesh
      mesh.visible = skid.length > 0 && (skid.stays || skid.age < SKID_TIME)
      if (!mesh.visible) continue
      mesh.position.z += scrolled
      mesh.scale.set(1.9, 1, skid.length * Math.min(1, 0.05 + skid.age / 0.18))
      mesh.material.opacity = 0.55 * (skid.stays ? 1 : 1 - skid.age / SKID_TIME)
    }
    this.updateWheel(dt, scrolled)
  }

  updateStar(star, dt, camera) {
    star.age += dt
    const t = star.age / STAR_TIME
    star.active = t < 1
    star.group.visible = star.active
    const flash = star.age / FLASH_TIME
    star.flash.visible = star.flashing && flash < 1
    if (star.flash.visible) {
      star.flash.scale.setScalar(star.size * (0.8 + flash * 0.6))
      star.flash.material.opacity = 0.5 * (1 - flash)
    }
    if (!star.active) return
    // Pops out with a little overshoot, holds, then shrinks away.
    const pop = t < 0.18 ? (t / 0.18) * 1.15 : 1.15 - Math.min(0.15, (t - 0.18) * 0.8)
    star.group.scale.setScalar(Math.max(0.01, star.size * (star.still ? 1 : pop) * (t > 0.5 ? 1 - (t - 0.5) / 0.5 : 1)))
    // Faces the camera, swinging a little so its thickness shows.
    star.group.quaternion.copy(camera.quaternion)
    if (star.still) return
    star.group.rotateY(Math.sin(star.age * 9) * 0.45)
    star.group.rotateZ(star.spin * star.age * 1.8)
  }

  updateWheel(dt, scrolled) {
    const wheel = this.wheel
    if (!wheel.active) return
    wheel.age += dt
    // It rolls to a stop and stays beside the wreck.
    if (wheel.age >= WHEEL_TIME) {
      wheel.active = false
      return
    }
    move(wheel, dt)
    wheel.z += scrolled
    wheel.angle -= wheel.spin * dt * (1 - wheel.age / WHEEL_TIME)
    const { mesh } = wheel
    mesh.visible = true
    mesh.position.set(wheel.x, wheel.y, wheel.z)
    // Falls over at the end.
    const fall = Math.max(0, wheel.age / WHEEL_TIME - 0.6) / 0.4
    mesh.rotation.set(wheel.angle, 0.5, fall * fall * (Math.PI / 2))
    mesh.position.y = Math.max(wheel.y - fall * fall * (WHEEL.radius - WHEEL.width / 2), WHEEL.width / 2)
  }

  clear() {
    for (const pool of [this.smoke, this.sparks, this.bolts]) pool.clear()
    for (const star of this.stars) star.active = star.group.visible = star.flash.visible = false
    for (const skid of this.skids) {
      skid.length = 0
      skid.mesh.visible = false
    }
    this.wheel.active = this.wheel.mesh.visible = false
  }

  dispose() {
    for (const thing of this.owned) thing.dispose()
  }
}
