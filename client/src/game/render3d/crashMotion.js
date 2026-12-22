// How cars move when they collide, as plain functions of time. Looks only:
// the simulation has already decided everything before these run.
//
// A pose is { x, y, z, yaw, pitch, roll }: an offset from where the car
// really is (y = height of its lowest point above the road) and a turn in
// radians. `dir` is the way the car is pushed: 1 right, -1 left.

import { RENDER3D } from '../config/gameConfig.js'

const STILL = Object.freeze({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 })

const clamp01 = (u) => Math.min(1, Math.max(0, u))
const easeOut = (u) => 1 - (1 - clamp01(u)) ** 3
/** One bounce of height `h` between `start` and `start + length`. */
const bounce = (t, start, length, h) => {
  const u = (t - start) / length
  return u <= 0 || u >= 1 ? 0 : 4 * h * u * (1 - u)
}

/** Seconds of animation shown after `t` real seconds of a Classic crash. */
export function slowMotion(t, { from, to, rate } = RENDER3D.collision.slowMotion) {
  const slowed = Math.min(Math.max(0, t - from), to - from)
  return t - slowed * (1 - rate)
}

/** 0..1..0: how far the camera has moved in on a Classic crash. */
export function pushIn(t, duration) {
  const back = clamp01((t - duration * 0.55) / (duration * 0.45))
  return easeOut(t / 0.22) * (1 - back * back * (3 - 2 * back))
}

/** The player's car in Classic: hops, spins partway and lands tilted. */
export function wreckPose(t, dir, variety = 0.5) {
  const spin = easeOut(t / 0.95)
  return {
    x: dir * 7 * spin,
    y: bounce(t, 0, 0.55, 15) + bounce(t, 0.55, 0.26, 3.5),
    z: 5 * spin,
    yaw: -dir * (1.7 + variety * 1.1) * spin,
    // The nose digs in first, then the car rests on its missing wheel.
    pitch: -0.4 * Math.sin(Math.PI * clamp01(t / 0.55)) - 0.07 * spin,
    roll: dir * (0.13 * spin + 0.3 * Math.sin(Math.PI * clamp01(t / 0.55))),
  }
}

/** The car hit in Classic: thrown forward, tumbling, onto wheels or roof. */
export function tumblePose(t, dir, variety = 0.5) {
  const slide = easeOut(t / 1.05)
  const turns = variety < 0.5 ? 0.5 : 1
  return {
    x: dir * 9 * slide,
    y: bounce(t, 0, 0.68, 22) + bounce(t, 0.68, 0.28, 5),
    z: -44 * slide,
    yaw: -dir * (0.35 + variety * 0.5) * slide,
    pitch: 0,
    // The turning is over when it lands, so it never rolls through the road.
    roll: -dir * Math.PI * 2 * turns * clamp01(t / 0.68),
  }
}

/** A crash in a race: a hop and a wobble, always over the car's real spot. */
export function hopPose(t, dir) {
  const length = 0.75
  if (t < 0 || t >= length) return STILL
  const left = 1 - t / length
  return {
    x: 0,
    y: bounce(t, 0, 0.36, 8) + bounce(t, 0.36, 0.2, 2),
    z: 0,
    yaw: -dir * 0.16 * Math.sin(t * 13) * left,
    pitch: -0.22 * Math.sin(Math.PI * clamp01(t / 0.36)),
    roll: -dir * 0.3 * Math.sin(t * 17) * left,
  }
}

/** A bump between racers: a quick tilt away from the other car. */
export function joltPose(t, dir) {
  const length = 0.42
  if (t < 0 || t >= length) return STILL
  const u = t / length
  return {
    x: 0,
    y: bounce(t, 0, 0.24, 2.4),
    z: 0,
    yaw: -dir * 0.1 * Math.sin(Math.PI * u),
    pitch: 0,
    roll: -dir * 0.32 * Math.sin(Math.PI * u) * (1 - u * 0.5),
  }
}

/** Traffic hit in a race: flies off the road. Null once it is gone. */
export function knockedOffPose(t, dir) {
  if (t >= 1) return null
  return { x: dir * 155 * t, y: 4 * 24 * t * (1 - t), z: -40 * t, yaw: -dir * 2.6 * t, pitch: 0, roll: -dir * 8.5 * t }
}

/** Which way a car at `x` is pushed by one at `otherX`; `tie` if dead ahead. */
export function pushDirection(x, otherX, tie) {
  if (Math.abs(x - otherX) > 2) return x > otherX ? 1 : -1
  return tie
}

/**
 * How far a turned car must be lifted for its lowest corner to touch the
 * road, treating it as a box turned about its middle.
 */
export function clearance(pitch, roll, halfWidth, halfHeight, halfLength) {
  const cosRoll = Math.abs(Math.cos(roll))
  const reach =
    halfWidth * Math.abs(Math.sin(roll)) * Math.abs(Math.cos(pitch)) +
    halfHeight * cosRoll * Math.abs(Math.cos(pitch)) +
    halfLength * Math.abs(Math.sin(pitch))
  return reach - halfHeight
}
