import { COLORS, ROAD, WORLD } from '../config/gameConfig.js'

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

    // Roadside.
    ctx.fillStyle = COLORS.grass
    ctx.fillRect(0, 0, WORLD.width, WORLD.height)
    drawScrollingStripes(ctx, distance, 0, left - ROAD.kerbWidth, 24, COLORS.grassDark)
    drawScrollingStripes(ctx, distance, right + ROAD.kerbWidth, WORLD.width - right - ROAD.kerbWidth, 24, COLORS.grassDark)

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
