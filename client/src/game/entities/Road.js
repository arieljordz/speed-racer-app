import { ROAD, WORLD } from '../config/gameConfig.js'
import { drawGrass, drawRoadSurface, hash01 } from '../render/roadArt.js'
import { drawScenery, scenerySize } from '../render/sprites.js'

export { hash01 }

/**
 * The scrolling road. `distance` is the total distance travelled in world
 * units; it never wraps, so it doubles as the run's distance and can be
 * interpolated between steps without wrap-around glitches.
 */
export class Road {
  constructor() {
    this.reset()
  }

  reset() {
    this.distance = 0
    this.prevDistance = 0
  }

  update(dt, speed) {
    this.prevDistance = this.distance
    this.distance += speed * dt
  }

  renderDistance(alpha) {
    return this.prevDistance + (this.distance - this.prevDistance) * alpha
  }

  draw(ctx, alpha) {
    const distance = this.renderDistance(alpha)
    const right = ROAD.left + ROAD.width
    const verge = ROAD.left - ROAD.kerbWidth

    drawGrass(ctx, distance, verge, right + ROAD.kerbWidth)
    drawRoadsideScenery(ctx, distance, verge, right + ROAD.kerbWidth)
    drawRoadSurface(ctx, distance)
  }
}

/** What sits at roadside slot `index` on `side` (0 left, 1 right), if anything. */
export function sceneryAt(index, side) {
  const roll = hash01(index * 2 + side)
  if (roll < ROAD.treeChance) return 'tree'
  if (roll < ROAD.treeChance + ROAD.bushChance) return 'bush'
  if (roll < ROAD.treeChance + ROAD.bushChance + ROAD.rockChance) return 'rock'
  return null
}

/**
 * Trees, bushes and rocks on the verges. Slot k sits at road position
 * k x scenerySpacing; its screen y is distance - position, so it scrolls
 * down with the road.
 */
function drawRoadsideScenery(ctx, distance, leftVergeWidth, rightVergeX) {
  const spacing = ROAD.scenerySpacing
  const maxHeight = 18
  // Slots whose sprite overlaps the screen: y from -maxHeight to WORLD.height.
  const first = Math.ceil((distance - WORLD.height - maxHeight) / spacing)
  const last = Math.floor(distance / spacing)
  const rightVergeWidth = WORLD.width - rightVergeX

  for (let k = first; k <= last; k++) {
    const y = distance - k * spacing - maxHeight
    for (let side = 0; side < 2; side++) {
      const kind = sceneryAt(k, side)
      if (!kind) continue
      const { width } = scenerySize(kind)
      const vergeWidth = side === 0 ? leftVergeWidth : rightVergeWidth
      const room = Math.max(0, vergeWidth - width)
      const x = (side === 0 ? 0 : rightVergeX) + Math.floor(hash01(k * 7 + side * 3 + 1) * (room + 1))
      drawScenery(ctx, kind, x, y)
    }
  }
}
