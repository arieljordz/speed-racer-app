// Cartoon road pieces. Textured parts (asphalt speckle, grass with
// flowers) are drawn once into tiles at the current pixel scale and then
// scrolled, so each frame only copies images.

import { COLORS, ROAD, WORLD } from '../config/gameConfig.js'

// Tile heights in world units. Patterns repeat exactly at these heights.
const ASPHALT_TILE = 64
const GRASS_TILE = 96
const GRASS_STRIPE = 24

/** Stable pseudo-random number in [0, 1) for an integer. */
export function hash01(n) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b)
  x ^= x >>> 13
  x = Math.imul(x, 0xc2b2ae35)
  x ^= x >>> 16
  return (x >>> 0) / 4294967296
}

/**
 * Exact pixels per world unit. Unlike the car sprites, tiles are not
 * rounded to a nearby scale: they are stamped edge to edge, and any
 * stretching would blur their edges into visible seams. They are only
 * rebuilt when the screen is resized.
 */
function exactScaleOf(ctx) {
  const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null
  return t ? Math.hypot(t.a, t.b) || 1 : 1
}

function createCanvas(width, height) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

const tiles = new Map()

function getTile(key, scale, width, height, paint) {
  const cacheKey = `${key}@${scale}`
  let tile = tiles.get(cacheKey)
  if (tile) return tile
  // Drop tiles for other scales (the screen was resized).
  for (const k of tiles.keys()) if (!k.endsWith(`@${scale}`)) tiles.delete(k)
  tile = createCanvas(Math.ceil(width * scale), Math.ceil(height * scale))
  const tctx = tile.getContext('2d')
  tctx.scale(scale, scale)
  paint(tctx)
  tiles.set(cacheKey, tile)
  return tile
}

export function paintAsphalt(ctx, width) {
  // Fill past the edges: at fractional scales the tile's last pixel row is
  // only partly inside ASPHALT_TILE and would otherwise show as a seam.
  ctx.fillStyle = COLORS.road
  ctx.fillRect(0, 0, width + 1, ASPHALT_TILE + 1)
  // Speckles, kept clear of the tile's top and bottom so tiles join cleanly.
  for (let i = 0; i < 90; i++) {
    const x = hash01(i * 3 + 1) * width
    const y = 1 + hash01(i * 3 + 2) * (ASPHALT_TILE - 2)
    ctx.fillStyle = hash01(i * 3 + 3) < 0.5 ? COLORS.roadSpeckleLight : COLORS.roadSpeckleDark
    ctx.beginPath()
    ctx.arc(x, y, 0.35 + hash01(i * 7) * 0.35, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** `count` is how many tufts and flowers to scatter over the tile. */
export function paintGrass(ctx, width, count = 26) {
  ctx.fillStyle = COLORS.grass
  ctx.fillRect(0, 0, width + 1, GRASS_TILE + 1)
  ctx.fillStyle = COLORS.grassDark
  for (let y = 0; y < GRASS_TILE; y += GRASS_STRIPE * 2) ctx.fillRect(0, y, width, GRASS_STRIPE)
  // Grass tufts and flowers.
  for (let i = 0; i < count; i++) {
    const x = 1.5 + hash01(i * 5 + 11) * (width - 3)
    const y = 2 + hash01(i * 5 + 12) * (GRASS_TILE - 4)
    if (hash01(i * 5 + 13) < 0.55) {
      ctx.strokeStyle = '#2f7d3b'
      ctx.lineWidth = 0.5
      ctx.beginPath()
      ctx.moveTo(x - 0.8, y + 0.8)
      ctx.lineTo(x - 0.3, y - 0.6)
      ctx.moveTo(x, y + 0.8)
      ctx.lineTo(x + 0.5, y - 0.8)
      ctx.stroke()
    } else {
      ctx.fillStyle = COLORS.flowers[Math.floor(hash01(i * 5 + 14) * COLORS.flowers.length)]
      ctx.beginPath()
      ctx.arc(x, y, 0.75, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

/**
 * Draws a tile repeatedly down the screen, scrolled by `distance`.
 * Each copy lands on whole device pixels at its exact pixel size, so the
 * image is never resampled and no seams show where copies meet.
 */
function drawScrollingTile(ctx, tile, scale, x, width, tileHeight, distance) {
  const step = tile.height / scale
  const offset = distance % step
  const left = Math.round(x * scale) / scale
  const tileWidth = Math.max(width, tile.width / scale)
  for (let y = offset - step; y < WORLD.height; y += step) {
    ctx.drawImage(tile, left, Math.round(y * scale) / scale, tileWidth, step)
  }
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r)
  else ctx.rect(x, y, w, h)
}

/** Grass verges on both sides of the road. */
export function drawGrass(ctx, distance, leftWidth, rightX) {
  const scale = exactScaleOf(ctx)
  const rightWidth = WORLD.width - rightX
  const left = getTile(`grass:${leftWidth}`, scale, leftWidth, GRASS_TILE, (t) => paintGrass(t, leftWidth))
  drawScrollingTile(ctx, left, scale, 0, leftWidth, GRASS_TILE, distance)
  const right = getTile(`grass:${rightWidth}`, scale, rightWidth, GRASS_TILE, (t) => paintGrass(t, rightWidth))
  drawScrollingTile(ctx, right, scale, rightX, rightWidth, GRASS_TILE, distance)
}

/** Asphalt, edge lines, rounded kerbs and lane dashes. */
export function drawRoadSurface(ctx, distance) {
  const { left, width, laneWidth, laneCount, kerbWidth, kerbSegment } = ROAD
  const right = left + width
  const scale = exactScaleOf(ctx)

  const asphalt = getTile(`asphalt:${width}`, scale, width, ASPHALT_TILE, (t) => paintAsphalt(t, width))
  drawScrollingTile(ctx, asphalt, scale, left, width, ASPHALT_TILE, distance)

  // Soft shadow where the road meets the kerbs.
  ctx.fillStyle = COLORS.roadEdgeShadow
  ctx.fillRect(left, 0, 3, WORLD.height)
  ctx.fillRect(right - 3, 0, 3, WORLD.height)

  // Kerbs: white base with rounded red blocks.
  ctx.fillStyle = COLORS.kerbB
  ctx.fillRect(left - kerbWidth, 0, kerbWidth, WORLD.height)
  ctx.fillRect(right, 0, kerbWidth, WORLD.height)
  const period = kerbSegment * 2
  const offset = distance % period
  ctx.fillStyle = COLORS.kerbA
  for (let y = offset - period; y < WORLD.height; y += period) {
    roundedRect(ctx, left - kerbWidth + 0.5, y + 0.5, kerbWidth - 1, kerbSegment - 1, 1.5)
    ctx.fill()
    roundedRect(ctx, right + 0.5, y + 0.5, kerbWidth - 1, kerbSegment - 1, 1.5)
    ctx.fill()
  }
  // Dark outlines give the kerbs the same cartoon edge as the cars.
  ctx.fillStyle = COLORS.outline
  ctx.fillRect(left - kerbWidth - 0.6, 0, 0.6, WORLD.height)
  ctx.fillRect(right + kerbWidth, 0, 0.6, WORLD.height)

  // Solid edge lines.
  ctx.fillStyle = COLORS.edgeLine
  ctx.fillRect(left + 2, 0, ROAD.edgeLineWidth, WORLD.height)
  ctx.fillRect(right - 2 - ROAD.edgeLineWidth, 0, ROAD.edgeLineWidth, WORLD.height)

  // Rounded lane dashes.
  const dashPeriod = ROAD.dashLength + ROAD.dashGap
  const dashOffset = distance % dashPeriod
  ctx.fillStyle = COLORS.laneDash
  for (let lane = 1; lane < laneCount; lane++) {
    const x = left + laneWidth * lane - ROAD.dashWidth / 2
    for (let y = dashOffset - dashPeriod; y < WORLD.height; y += dashPeriod) {
      roundedRect(ctx, x, y, ROAD.dashWidth, ROAD.dashLength, ROAD.dashWidth / 2)
      ctx.fill()
    }
  }
}
