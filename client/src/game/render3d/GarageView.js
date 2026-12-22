import { CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { CAR_BOX } from '../render/sprites.js'
import { RACERS } from '../config/racers.js'
import { CarFactory } from './Car3D.js'
import { createOutlineMaterial, createShadowMaterial, createToonMaterial } from './materials.js'

// Radians per second, and the three-quarter angle shown when still.
const TURN_SPEED = 0.7
const STILL_ANGLE = 2.55
const STILL_SIZE = 192

/** One car on a round platform, with its own small WebGL canvas. */
class CarStage {
  constructor(canvas, { platform }) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.scene = new Scene()
    this.camera = new PerspectiveCamera(24, 1, 10, 400)
    const sun = new DirectionalLight('#fff6e0', 2.3)
    sun.position.set(-0.55, 1, 0.75)
    this.scene.add(sun, new HemisphereLight('#ffffff', '#8fa0b8', 0.95))
    this.materials = { toon: createToonMaterial(), outline: createOutlineMaterial(), shadow: createShadowMaterial() }
    this.cars = new CarFactory(this.materials)
    this.car = this.cars.create()
    this.turntable = new Group()
    this.turntable.add(this.car.group)
    this.scene.add(this.turntable)
    this.platform = []
    if (platform) this.addPlatform()
    // Far enough back that the platform's full width always fits.
    this.reach = platform ? 90 : 92
    this.camera.position.set(0, this.reach * 0.52, this.reach * 0.86)
    this.camera.lookAt(0, platform ? 3 : 5, 0)
  }

  addPlatform() {
    const disc = (radius, height, y, color) => {
      const mesh = new Mesh(new CylinderGeometry(radius, radius, height, 48), new MeshBasicMaterial({ color }))
      mesh.position.y = y
      this.scene.add(mesh)
      this.platform.push(mesh)
    }
    disc(22.6, 3.4, -2.2, '#070918')
    disc(22, 2.6, -1.9, '#b5780c')
    disc(22, 0.4, -0.5, '#ffd23f')
    disc(20, 0.4, -0.2, '#585d6a')
  }

  resize(width, height, dpr) {
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  draw(racer, angle) {
    this.car.setLook(racer.model, racer.colors)
    // Centre the car on the turntable, wheels still.
    this.car.place(90, 320 - CAR_BOX.height / 2, 0)
    this.turntable.rotation.y = angle
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.cars.dispose()
    for (const mesh of this.platform) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    this.materials.toon.gradientMap.dispose()
    this.materials.shadow.map.dispose()
    for (const material of Object.values(this.materials)) material.dispose()
    this.renderer.dispose()
    // Browsers allow only a few live contexts and drop the oldest, which
    // would be the game's. The canvas is never reused, so give it back now.
    this.renderer.forceContextLoss()
  }
}

/**
 * Shows racers on a slowly turning platform inside `container`. With
 * reduced motion the car holds still at an angle.
 */
export function mountGarage(container, { racer, reducedMotion }) {
  const canvas = document.createElement('canvas')
  canvas.className = 'absolute inset-0 h-full w-full'
  const stage = new CarStage(canvas, { platform: true })
  container.append(canvas)
  let current = racer
  let angle = STILL_ANGLE
  let last = 0
  let frame = null

  const tick = (now) => {
    if (last) angle += (Math.min(100, now - last) / 1000) * TURN_SPEED
    last = now
    stage.draw(current, angle)
    frame = requestAnimationFrame(tick)
  }
  const resize = () => {
    if (!container.clientWidth || !container.clientHeight) return
    stage.resize(container.clientWidth, container.clientHeight, window.devicePixelRatio || 1)
    stage.draw(current, angle)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(container)
  resize()
  if (!reducedMotion) frame = requestAnimationFrame(tick)

  return {
    setRacer(next) {
      current = next
      stage.draw(current, angle)
    },
    dispose() {
      if (frame !== null) cancelAnimationFrame(frame)
      observer.disconnect()
      canvas.remove()
      stage.dispose()
    },
  }
}

let stills = null

/** Pictures of every racer as data URLs by ID, drawn once and kept. */
export function racerStills() {
  if (stills) return stills
  const canvas = document.createElement('canvas')
  const stage = new CarStage(canvas, { platform: false })
  try {
    stage.resize(STILL_SIZE, STILL_SIZE, 1)
    stills = Object.fromEntries(
      RACERS.map((racer) => {
        stage.draw(racer, STILL_ANGLE)
        return [racer.id, canvas.toDataURL('image/png')]
      }),
    )
  } finally {
    stage.dispose()
  }
  return stills
}
