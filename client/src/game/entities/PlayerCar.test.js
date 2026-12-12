import { describe, expect, it } from 'vitest'
import { PLAYER, ROAD, WORLD, laneCenterX } from '../config/gameConfig.js'
import { PlayerCar } from './PlayerCar.js'

const STEP = 1 / 60

function settle(car, seconds = 0.5) {
  for (let t = 0; t < seconds; t += STEP) car.update(STEP)
}

describe('PlayerCar', () => {
  it('starts centred in the start lane near the bottom of the world', () => {
    const car = new PlayerCar()
    expect(car.lane).toBe(PLAYER.startLane)
    expect(car.x).toBe(laneCenterX(PLAYER.startLane))
    expect(car.y + car.height).toBe(WORLD.height - PLAYER.bottomMargin)
  })

  it('moves one lane left and right', () => {
    const car = new PlayerCar()
    car.moveBy(-1)
    settle(car)
    expect(car.lane).toBe(0)
    expect(car.x).toBe(laneCenterX(0))

    car.moveBy(1)
    car.moveBy(1)
    settle(car)
    expect(car.lane).toBe(2)
    expect(car.x).toBe(laneCenterX(2))
  })

  it('does not move past the outer lanes', () => {
    const car = new PlayerCar()
    car.moveBy(-1)
    expect(car.moveBy(-1)).toBe(false)
    settle(car)
    expect(car.lane).toBe(0)

    for (let i = 1; i < ROAD.laneCount; i++) car.moveBy(1)
    expect(car.moveBy(1)).toBe(false)
    settle(car)
    expect(car.lane).toBe(ROAD.laneCount - 1)
  })

  it('slides between lanes over the lane-change duration', () => {
    const car = new PlayerCar()
    const startX = car.x
    car.moveBy(1)
    car.update(STEP)
    expect(car.x).toBeGreaterThan(startX)
    expect(car.x).toBeLessThan(laneCenterX(2))
    settle(car, PLAYER.laneChangeDuration + STEP)
    expect(car.x).toBe(laneCenterX(2))
  })

  it('keeps the hitbox inside the sprite and following the car', () => {
    const car = new PlayerCar()
    const bounds = car.getBounds()
    expect(bounds.width).toBeLessThan(car.width)
    expect(bounds.height).toBeLessThan(car.height)
    expect(bounds.x + bounds.width / 2).toBeCloseTo(car.x)

    car.moveBy(-1)
    car.update(STEP)
    expect(car.getBounds().x + bounds.width / 2).toBeCloseTo(car.x) // uses interpolated position mid-slide
  })

  it('stays inside the road in every lane', () => {
    const car = new PlayerCar()
    for (let lane = 0; lane < ROAD.laneCount; lane++) {
      const x = laneCenterX(lane)
      expect(x - car.width / 2).toBeGreaterThanOrEqual(ROAD.left)
      expect(x + car.width / 2).toBeLessThanOrEqual(ROAD.left + ROAD.width)
    }
  })

  it('interpolates its render position between steps', () => {
    const car = new PlayerCar()
    car.moveBy(1)
    car.update(STEP)
    const mid = car.renderX(0.5)
    expect(mid).toBeGreaterThan(car.prevX)
    expect(mid).toBeLessThan(car.x)
  })
})

describe('PlayerCar lean (drawing only)', () => {
  it('leans toward the move, strongest mid-slide, and not at rest', () => {
    const car = new PlayerCar()
    expect(car.leanAmount()).toBe(0)
    car.moveBy(1)
    car.update(PLAYER.laneChangeDuration / 2)
    expect(car.leanAmount()).toBeCloseTo(1, 1)
    car.update(PLAYER.laneChangeDuration)
    expect(car.leanAmount()).toBe(0)

    car.moveBy(-1)
    car.update(PLAYER.laneChangeDuration / 4)
    expect(car.leanAmount()).toBeLessThan(0)
  })

  it('does not change the hitbox', () => {
    const car = new PlayerCar()
    car.moveBy(1)
    car.update(PLAYER.laneChangeDuration / 2)
    const box = { ...car.getBounds() }
    expect(box.x).toBeCloseTo(car.x - PLAYER.width / 2 + PLAYER.hitboxInsetX)
  })
})
