// Camera maths for the 3D view. Pure numbers (no Three.js), so it can be
// tested without a browser.
//
// Scene axes: x runs across the road (0 = centre), y is up, and z runs
// along it towards the camera. The simulation's flat world maps straight
// onto the ground: world x -> x - WORLD.width / 2, and world y (0 at the
// far end, WORLD.height at the near end) -> z = y - WORLD.height.

import { RENDER3D, WORLD } from '../config/gameConfig.js'

const RAD = Math.PI / 180
const ASPECT = WORLD.width / WORLD.height

export const sceneX = (worldX) => worldX - WORLD.width / 2
export const sceneZ = (worldY) => worldY - WORLD.height

/**
 * Places the camera so the bottom edge of the picture lies on the near
 * edge of the world and shows exactly `nearHalfWidth` either side of the
 * road's centre. `nearAngle` (degrees below the horizontal at which that
 * edge is seen) sets the tilt: 90 would look straight down on it.
 */
export function cameraPose({ fov, nearAngle, nearHalfWidth } = RENDER3D.camera) {
  const half = (fov / 2) * RAD
  const near = nearAngle * RAD
  const reach = nearHalfWidth / (Math.sin(half) * ASPECT)
  return {
    fov,
    height: reach * Math.sin(near),
    z: reach * Math.cos(near),
    // Angle of the view's centre below the horizontal, in radians.
    pitch: near - half,
  }
}

/** Distance along the view direction to a point on the ground. */
export function groundDepth(worldY, pose) {
  return (pose.z - sceneZ(worldY)) * Math.cos(pose.pitch) + pose.height * Math.sin(pose.pitch)
}

/** How far down the picture (0 top .. 1 bottom) a ground point appears. */
export function groundScreenY(worldY, pose) {
  const angle = Math.atan2(pose.height, pose.z - sceneZ(worldY))
  return 0.5 + Math.tan(angle - pose.pitch) / Math.tan((pose.fov / 2) * RAD) / 2
}
