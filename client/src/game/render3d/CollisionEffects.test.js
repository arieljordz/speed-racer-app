import { BoxGeometry, PerspectiveCamera } from 'three'
import { describe, expect, it } from 'vitest'
import { RENDER3D } from '../config/gameConfig.js'
import { CollisionEffects } from './CollisionEffects.js'
import { createOutlineMaterial, createToonMaterial } from './materials.js'

const camera = new PerspectiveCamera()
const make = () => new CollisionEffects({ toon: createToonMaterial(), outline: createOutlineMaterial() }, new BoxGeometry(), () => 0.5)
const { pools, kinds, flashGap } = RENDER3D.collision

function run(effects, seconds) {
  for (let t = 0; t < seconds; t += 1 / 60) effects.update(1 / 60, 0, camera)
}

describe('CollisionEffects', () => {
  it('throws out what the settings say, then comes to rest', () => {
    const effects = make()
    expect(effects.idle).toBe(true)
    effects.burst('crash', 0, 0)
    effects.update(1 / 60, 0, camera)
    expect(effects.smoke.active).toBe(kinds.crash.smoke)
    expect(effects.sparks.active).toBe(kinds.crash.sparks)
    expect(effects.bolts.active).toBe(kinds.crash.bolts)
    run(effects, 3)
    expect(effects.idle).toBe(true)
  })

  it('never creates anything during a race, however many collisions', () => {
    const effects = make()
    const before = effects.group.children.length
    for (let i = 0; i < 20; i++) effects.burst('crash', i, 0)
    effects.update(1 / 60, 0, camera)
    expect(effects.group.children.length).toBe(before)
    expect(effects.smoke.active).toBe(pools.smoke)
    expect(effects.sparks.active).toBe(pools.sparks)
  })

  it('shows only a burst and a little smoke with reduced motion', () => {
    const effects = make()
    effects.burst('wreck', 0, 0, { still: true })
    effects.update(1 / 60, 0, camera)
    expect(effects.stars[0].group.visible).toBe(true)
    expect(effects.stars[0].flash.visible).toBe(false)
    expect(effects.smoke.active).toBeGreaterThan(0)
    expect(effects.sparks.active + effects.bolts.active).toBe(0)
  })

  it('never flashes twice in quick succession', () => {
    const effects = make()
    const flashes = () => effects.stars.filter((star) => star.flash.visible).length
    effects.burst('crash', 0, 0)
    effects.burst('bump', 10, 0)
    effects.update(1 / 60, 0, camera)
    expect(flashes()).toBe(1)
    run(effects, flashGap)
    effects.burst('bump', 0, 0)
    effects.update(1 / 60, 0, camera)
    expect(flashes()).toBe(1)
  })

  it('leaves skid marks behind on the road, and clears everything', () => {
    const effects = make()
    effects.skid(0, 0, { width: 6 })
    effects.update(1 / 60, 25, camera)
    expect(effects.skids[0].mesh.position.z).toBeCloseTo(25)
    effects.burst('wreck', 0, 0)
    effects.looseWheel(0, 0, 1)
    effects.update(1 / 60, 0, camera)
    effects.clear()
    effects.update(1 / 60, 0, camera)
    expect(effects.idle).toBe(true)
    expect(effects.skids.some((skid) => skid.mesh.visible)).toBe(false)
    expect(effects.wheel.mesh.visible).toBe(false)
  })
})
