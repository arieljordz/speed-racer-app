import { COLORS, ROAD, WORLD } from '../config/gameConfig.js'
import { drawScenery, scenerySize } from '../render/sprites.js'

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
    const { left, width, laneWidth, laneCount } = ROAD
    const right = left + width
    const verge = left - ROAD.kerbWidth

    // Roadside.
    ctx.fillStyle = COLORS.grass
    ctx.fillRect(0, 0, WORLD.width, WORLD.height)
    drawScrollingStripes(ctx, distance, 0, verge, 24, COLORS.grassDark)
    drawScrollingStripes(ctx, distance, right + ROAD.kerbWidth, WORLD.width - right - ROAD.kerbWidth, 24, COLORS.grassDark)
    drawRoadsideScenery(ctx, distance, verge, right + ROAD.kerbWidth)

    // Kerbs: alternating red/white blocks along both edges.
    ctx.fillStyle = COLORS.kerbB
    ctx.fillRect(left - ROAD.kerbWidth, 0, ROAD.kerbWidth, WORLD.height)
    ctx.fillRect(right, 0, ROAD.kerbWidth, WORLD.height)
    drawScrollingStripes(ctx, distance, left - ROAD.kerbWidth, ROAD.kerbWidth, ROAD.kerbSegment, COLORS.kerbA)
    drawScrollingStripes(ctx, distance, right, ROAD.kerbWidth, ROAD.kerbSegment, COLORS.kerbA)

    // Asphalt and solid edge lines.
    ctx.fillStyle = COLORS.road
    ctx.fillRect(left, 0, width, WORLD.height)
    ctx.fillStyle = COLORS.edgeLine
    ctx.fillRect(left + 2, 0, ROAD.edgeLineWidth, WORLD.height)
    ctx.fillRect(right - 2 - ROAD.edgeLineWidth, 0, ROAD.edgeLineWidth, WORLD.height)

    // Dashed lane dividers.
    const period = ROAD.dashLength + ROAD.dashGap
    // Round to whole world units so dashes move in crisp pixel steps.
    const offset = Math.floor(distance % period)
    ctx.fillStyle = COLORS.laneDash
    for (let lane = 1; lane < laneCount; lane++) {
      const x = Math.round(left + laneWidth * lane - ROAD.dashWidth / 2)
      for (let y = offset - period; y < WORLD.height; y += period) {
        ctx.fillRect(x, y, ROAD.dashWidth, ROAD.dashLength)
      }
    }
  }
}

/** Draws evenly spaced horizontal stripes that scroll down with distance. */
function drawScrollingStripes(ctx, distance, x, width, segment, color) {
  if (width <= 0) return
  const period = segment * 2
  const offset = Math.floor(distance % period)
  ctx.fillStyle = color
  for (let y = offset - period; y < WORLD.height; y += period) {
    ctx.fillRect(x, y, width, segment)
  }
}

/** Stable pseudo-random number in [0, 1) for an integer, so scenery never flickers. */
export function hash01(n) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b)
  x ^= x >>> 13
  x = Math.imul(x, 0xc2b2ae35)
  x ^= x >>> 16
  return (x >>> 0) / 4294967296
}

/** What sits at roadside slot `index` on `side` (0 left, 1 right), if anything. */
export function sceneryAt(index, side) {
  const roll = hash01(index * 2 + side)
  if (roll < ROAD.treeChance) return 'tree'
  if (roll < ROAD.treeChance + ROAD.bushChance) return 'bush'
  return null
}

/**
 * Trees and bushes on the verges. Slot k sits at road position
 * k x scenerySpacing; its screen y is distance - position, so it scrolls
 * down with the road.
 */
function drawRoadsideScenery(ctx, distance, leftVergeWidth, rightVergeX) {
  const spacing = ROAD.scenerySpacing
  const maxHeight = 16
  // Slots whose sprite overlaps the screen: y from -maxHeight to WORLD.height.
  const first = Math.ceil((distance - WORLD.height - maxHeight) / spacing)
  const last = Math.floor(distance / spacing)
  const rightVergeWidth = WORLD.width - rightVergeX

  for (let k = first; k <= last; k++) {
    const y = Math.floor(distance - k * spacing) - maxHeight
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
