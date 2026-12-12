// Cartoon-style cars and roadside scenery, drawn with Canvas paths (no
// image files, so they work offline and stay sharp at any screen size).
//
// Style: cel-shaded. Bold dark outline, flat body colour, one shade tone
// on the right-hand side (light comes from the top left), one glossy
// highlight, and a soft drop shadow. Cars are seen from directly above
// with the front at the top. No faces: personality comes from shape,
// colour and livery.
//
// Drawing paths every frame is too slow for phones, so each car and
// scenery item is drawn once into a small cached canvas at the screen's
// current pixel scale, and frames just stamp those images. See
// spriteCache below.

export const CAR_BOX = { width: 20, height: 32 }
// Room around the car box for wheels that stick out and the shadow.
const CAR_PAD = 3

const OUTLINE = '#141821'
const GLASS = '#26364f'
const GLASS_SHINE = 'rgba(255, 255, 255, 0.4)'
const HIGHLIGHT = 'rgba(255, 255, 255, 0.55)'
const SHADOW = 'rgba(0, 0, 0, 0.28)'
const TYRE = '#16181d'
const TREAD = '#4a4f5c'
const HEADLIGHT = '#fff3b0'
const TAIL_LIGHT = '#ff4545'
const TRIM = '#2a2e38'
const ROOF_LIGHT = '#ffb020'
const ROUNDEL = '#ffffff'

/** Tyre tread animation frames; the tread pattern repeats after these. */
export const TREAD_FRAMES = 3
// World units the car must travel to advance one tread frame.
export const TREAD_STEP = 2.5

// Each model is described as data and drawn by one routine, so the
// differences between cars are easy to see and test. Y values run from
// the front (0) to the back (32) of the car box.
//   bodyX/bodyW   body left edge and width
//   front/back    corner radius at the nose and the tail
//   windshield, roof, rearWindow, bed   [startY, endY] bands
//   racer         selectable racer: gets the white roof roundel
export const CAR_MODELS = {
  // --- Racers (config/racers.js) ---
  // Low sports car: pointed nose, centre stripe, star decals, spoiler.
  nova: {
    racer: true,
    bodyX: 2.5,
    bodyW: 15,
    front: 7,
    back: 4,
    windshield: [9, 13.5],
    roof: [13.5, 21],
    rearWindow: [21, 24.5],
    centreStripe: true,
    stars: true,
    spoiler: true,
  },
  // Boxy pickup: roof light bar, tool bed, patched panels.
  gus: {
    racer: true,
    bodyX: 2,
    bodyW: 16,
    front: 2.5,
    back: 2,
    windshield: [7.5, 11],
    lightBar: [11, 12.5],
    roof: [12.5, 18],
    bed: [19, 29],
    patches: true,
    bumper: true,
  },
  // Rounded coupe with twin pinstripes and a tapered tail.
  vega: {
    racer: true,
    bodyX: 3,
    bodyW: 14,
    front: 7,
    back: 7,
    windshield: [8.5, 13],
    roof: [13, 20.5],
    rearWindow: [20.5, 24],
    pinstripes: true,
  },
  // Wide muscle car: long hood with scoops, twin stripes, gold roof band.
  ironsides: {
    racer: true,
    bodyX: 1.5,
    bodyW: 17,
    front: 3.5,
    back: 3,
    windshield: [12, 15],
    roof: [15, 21.5],
    roofBand: [15, 16.8],
    rearWindow: [21.5, 24],
    twinStripes: true,
    scoops: true,
    bumper: true,
  },

  // --- Traffic ---
  sedan: { bodyX: 2, bodyW: 16, front: 5, back: 4, windshield: [8, 12], roof: [12, 20], rearWindow: [20, 23.5] },
  van: { bodyX: 1.5, bodyW: 17, front: 3.5, back: 2.5, windshield: [3, 7], roof: [7, 30.5], roofRibs: true },
  pickup: { bodyX: 2, bodyW: 16, front: 3, back: 2, windshield: [7, 11], roof: [11, 17], bed: [18, 29.5] },
}

export const ENEMY_MODELS = ['sedan', 'van', 'pickup']

// Wheel bands (front and rear), in car-box Y.
const WHEELS = [
  [5, 11],
  [21, 27],
]

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16)
  const r = Math.round(((n >> 16) & 255) * factor)
  const g = Math.round(((n >> 8) & 255) * factor)
  const b = Math.round((n & 255) * factor)
  return `rgb(${r}, ${g}, ${b})`
}

/** Rounded rectangle path with separate top and bottom corner radii. */
function roundedRect(ctx, x, y, w, h, rTop, rBottom = rTop) {
  const t = Math.min(rTop, w / 2, h / 2)
  const b = Math.min(rBottom, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + t, y)
  ctx.lineTo(x + w - t, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + t)
  ctx.lineTo(x + w, y + h - b)
  ctx.quadraticCurveTo(x + w, y + h, x + w - b, y + h)
  ctx.lineTo(x + b, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - b)
  ctx.lineTo(x, y + t)
  ctx.quadraticCurveTo(x, y, x + t, y)
  ctx.closePath()
}

function star(ctx, cx, cy, r) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? r : r * 0.45
    const angle = -Math.PI / 2 + (i * Math.PI) / 5
    ctx.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius)
  }
  ctx.closePath()
}

function fillBand(ctx, x, w, [y0, y1], color) {
  ctx.fillStyle = color
  ctx.fillRect(x, y0, w, y1 - y0)
}

function drawGlass(ctx, x, w, [y0, y1], inset) {
  roundedRect(ctx, x + inset, y0, w - inset * 2, y1 - y0, 1.4)
  ctx.fillStyle = GLASS
  ctx.fill()
  ctx.lineWidth = 0.6
  ctx.strokeStyle = OUTLINE
  ctx.stroke()
  // Diagonal reflection.
  ctx.strokeStyle = GLASS_SHINE
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.moveTo(x + inset + 1.5, y1 - 0.8)
  ctx.lineTo(x + inset + 3.5, y0 + 0.8)
  ctx.stroke()
}

/**
 * Draws a car model into the car box (0..20 x 0..32), front at the top.
 * `colors` = { body, stripe?, accent?, patch? }. `frame` picks the tyre
 * tread position (0..TREAD_FRAMES-1).
 */
export function paintCar(ctx, modelName, colors, frame = 0) {
  const m = CAR_MODELS[modelName] ?? CAR_MODELS.sedan
  const { width: W, height: H } = CAR_BOX
  const body = colors.body
  const stripe = colors.stripe ?? '#ffffff'
  const accent = colors.accent ?? stripe
  const { bodyX: x, bodyW: w } = m
  const right = x + w
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  // Soft drop shadow, offset down and to the right.
  roundedRect(ctx, x + 1.3, 1.8, w, H - 1, m.front, m.back)
  ctx.fillStyle = SHADOW
  ctx.fill()

  // Tyres poke out of both sides; tread stripes scroll with `frame`.
  const treadOffset = (frame % TREAD_FRAMES) * (2 / TREAD_FRAMES)
  for (const [y0, y1] of WHEELS) {
    for (const wx of [x - 1.4, right - 1.6]) {
      roundedRect(ctx, wx, y0, 3, y1 - y0, 1)
      ctx.fillStyle = TYRE
      ctx.fill()
      ctx.save()
      ctx.clip()
      ctx.fillStyle = TREAD
      for (let ty = y0 - 2 + treadOffset; ty < y1; ty += 2) ctx.fillRect(wx, ty, 3, 0.7)
      ctx.restore()
      ctx.lineWidth = 0.8
      ctx.strokeStyle = OUTLINE
      ctx.stroke()
    }
  }

  // Body, with everything painted on it clipped to its shape.
  roundedRect(ctx, x, 0.5, w, H - 1, m.front, m.back)
  ctx.fillStyle = body
  ctx.fill()
  ctx.save()
  ctx.clip()

  // Cel shade along the right side and the tail.
  ctx.fillStyle = shade(body, 0.72)
  ctx.fillRect(right - w * 0.24, 0, w, H)
  ctx.fillRect(x, H - 3, w, 3)

  if (m.centreStripe) fillBand(ctx, W / 2 - 1.6, 3.2, [0, H], stripe)
  if (m.pinstripes) {
    fillBand(ctx, x + 2.2, 0.8, [0, H], stripe)
    fillBand(ctx, right - 3, 0.8, [0, H], stripe)
  }
  if (m.twinStripes) {
    fillBand(ctx, W / 2 - 3.6, 1.8, [0, H], stripe)
    fillBand(ctx, W / 2 + 1.8, 1.8, [0, H], stripe)
  }
  if (m.bed) {
    // Open load bed: rim in the accent colour (or shade), dark floor.
    const rim = colors.accent ?? shade(body, 0.6)
    roundedRect(ctx, x + 1.5, m.bed[0], w - 3, m.bed[1] - m.bed[0], 1)
    ctx.fillStyle = rim
    ctx.fill()
    roundedRect(ctx, x + 3, m.bed[0] + 1.3, w - 6, m.bed[1] - m.bed[0] - 2.6, 0.8)
    ctx.fillStyle = TRIM
    ctx.fill()
    if (m.patches) {
      // Toolbox in the bed.
      ctx.fillStyle = shade(body, 0.85)
      ctx.fillRect(x + 4.5, m.bed[0] + 3, 4, 2.5)
    }
  }
  if (m.patches) {
    // Mismatched panels: a repair on the hood and one on the tail.
    const patch = colors.patch ?? shade(body, 0.8)
    roundedRect(ctx, x + 8.5, 2, 4, 3.5, 0.6)
    ctx.fillStyle = patch
    ctx.fill()
    ctx.fillRect(x + 1, H - 4, 5, 2.5)
  }
  if (m.roofBand) fillBand(ctx, x, w, m.roofBand, accent)
  if (m.roofRibs) {
    ctx.fillStyle = shade(body, 0.85)
    for (let ry = 10; ry < 29; ry += 4) ctx.fillRect(x + 3, ry, w - 6, 0.9)
  }

  // Glossy highlight along the upper-left of the hood and roof.
  ctx.fillStyle = HIGHLIGHT
  roundedRect(ctx, x + 1.6, m.front * 0.5 + 1.5, 1.3, Math.max(2, m.windshield[0] - m.front * 0.5 - 2.5), 0.6)
  ctx.fill()
  roundedRect(ctx, x + 2.4, m.roof[0] + 1, 1.1, Math.min(4, m.roof[1] - m.roof[0] - 2), 0.5)
  ctx.fill()
  ctx.restore()

  drawGlass(ctx, x, w, m.windshield, 2)
  if (m.rearWindow) drawGlass(ctx, x, w, m.rearWindow, 2.6)
  if (m.lightBar) {
    roundedRect(ctx, x + 2.5, m.lightBar[0], w - 5, m.lightBar[1] - m.lightBar[0], 0.6)
    ctx.fillStyle = ROOF_LIGHT
    ctx.fill()
    ctx.lineWidth = 0.5
    ctx.strokeStyle = OUTLINE
    ctx.stroke()
  }
  if (m.scoops) {
    roundedRect(ctx, W / 2 - 1.4, 3.5, 2.8, 5, 0.8)
    ctx.fillStyle = TRIM
    ctx.fill()
  }
  if (m.stars) {
    ctx.fillStyle = accent
    ctx.strokeStyle = OUTLINE
    ctx.lineWidth = 0.35
    for (const sx of [x + 3.2, right - 3.2]) {
      star(ctx, sx, 6, 1.5)
      ctx.fill()
      ctx.stroke()
    }
  }

  // Lights.
  ctx.fillStyle = HEADLIGHT
  for (const lx of [x + 2.8, right - 2.8]) {
    ctx.beginPath()
    ctx.ellipse(lx, 1.9, 1.3, 0.8, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = TAIL_LIGHT
  for (const lx of [x + 2.6, right - 2.6]) {
    ctx.beginPath()
    ctx.ellipse(lx, H - 1.7, 1.2, 0.7, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  // Bold outline around the body.
  roundedRect(ctx, x, 0.5, w, H - 1, m.front, m.back)
  ctx.lineWidth = 1.1
  ctx.strokeStyle = OUTLINE
  ctx.stroke()

  if (m.bumper) {
    roundedRect(ctx, x + 1, H - 1.4, w - 2, 1.6, 0.8)
    ctx.fillStyle = TRIM
    ctx.fill()
  }
  if (m.spoiler) {
    roundedRect(ctx, x - 1, H - 3.2, w + 2, 2.4, 1)
    ctx.fillStyle = TRIM
    ctx.fill()
    ctx.lineWidth = 0.7
    ctx.strokeStyle = OUTLINE
    ctx.stroke()
  }

  // Racers carry a white roof roundel that traffic never has.
  if (m.racer) {
    const cy = (Math.max(m.roof[0], m.roofBand?.[1] ?? 0) + m.roof[1]) / 2
    ctx.beginPath()
    ctx.arc(W / 2, cy, 2.3, 0, Math.PI * 2)
    ctx.fillStyle = ROUNDEL
    ctx.fill()
    ctx.lineWidth = 0.8
    ctx.strokeStyle = OUTLINE
    ctx.stroke()
  }
}

// --- Scenery ---

const SCENERY = {
  tree: { width: 14, height: 14 },
  bush: { width: 11, height: 7 },
  rock: { width: 7, height: 5 },
}
const SCENERY_PAD = 2

export function scenerySize(kind) {
  return SCENERY[kind]
}

function blob(ctx, circles) {
  ctx.beginPath()
  for (const [cx, cy, r] of circles) {
    ctx.moveTo(cx + r, cy)
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
  }
}

/** Outline a group of circles as one shape: thick dark stroke under the fill. */
function outlinedBlob(ctx, circles, fill, outline) {
  blob(ctx, circles)
  ctx.lineWidth = 1.6
  ctx.strokeStyle = outline
  ctx.stroke()
  blob(ctx, circles)
  ctx.fillStyle = fill
  ctx.fill()
}

export function paintScenery(ctx, kind) {
  if (kind === 'tree') {
    const canopy = [
      [5, 5, 4.2],
      [9.2, 4.6, 4],
      [7.4, 8.6, 4.4],
      [4, 8.8, 3.2],
      [10.6, 8.6, 3.2],
    ]
    ctx.fillStyle = SHADOW
    blob(
      ctx,
      canopy.map(([x, y, r]) => [x + 1.8, y + 1.8, r]),
    )
    ctx.fill()
    outlinedBlob(ctx, canopy, '#3f9e48', '#17401f')
    // Shade at the bottom right, highlights at the top left.
    ctx.fillStyle = '#2f7d3b'
    blob(ctx, [
      [9.2, 10, 2.6],
      [11, 8.2, 1.8],
    ])
    ctx.fill()
    ctx.fillStyle = '#6cc46a'
    blob(ctx, [
      [4.4, 4.2, 1.6],
      [8.4, 3.6, 1.2],
    ])
    ctx.fill()
  } else if (kind === 'bush') {
    const leaves = [
      [3, 4, 2.8],
      [6, 3.2, 3],
      [8.6, 4.2, 2.5],
    ]
    ctx.fillStyle = SHADOW
    blob(
      ctx,
      leaves.map(([x, y, r]) => [x + 1.2, y + 1.2, r]),
    )
    ctx.fill()
    outlinedBlob(ctx, leaves, '#4aa84f', '#17401f')
    ctx.fillStyle = '#ffd84a'
    blob(ctx, [
      [3.4, 3.4, 0.7],
      [7.6, 3, 0.7],
      [6, 5, 0.6],
    ])
    ctx.fill()
  } else if (kind === 'rock') {
    ctx.fillStyle = SHADOW
    roundedRect(ctx, 1.4, 1.4, 6, 4, 2)
    ctx.fill()
    roundedRect(ctx, 0.5, 0.5, 6, 4, 2)
    ctx.fillStyle = '#9aa0ab'
    ctx.fill()
    ctx.fillStyle = '#c3c8d0'
    ctx.fillRect(1.6, 1.3, 2, 1)
    roundedRect(ctx, 0.5, 0.5, 6, 4, 2)
    ctx.lineWidth = 0.8
    ctx.strokeStyle = '#2f333b'
    ctx.stroke()
  }
}

// --- Sprite cache ---

/** Pixels per world unit of the context's current transform. */
export function pixelScaleOf(ctx) {
  const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null
  const scale = t ? Math.hypot(t.a, t.b) : 1
  // Quantised so tiny float differences do not create new cache entries.
  return Math.max(1, Math.round(scale * 4) / 4)
}

function createCanvas(width, height) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

// One cache per pixel scale. Only a few scales are kept (the game canvas
// and the Garage preview), so a resize does not grow memory forever.
const caches = new Map()
const MAX_SCALES = 3

function cacheFor(scale) {
  let cache = caches.get(scale)
  if (!cache) {
    cache = new Map()
    caches.set(scale, cache)
    if (caches.size > MAX_SCALES) caches.delete(caches.keys().next().value)
  }
  return cache
}

/** Returns a cached canvas of `paint` drawn into a box at `scale`. */
function getSprite(key, scale, boxWidth, boxHeight, pad, paint) {
  const cache = cacheFor(scale)
  let sprite = cache.get(key)
  if (sprite) return sprite
  sprite = createCanvas(Math.ceil((boxWidth + pad * 2) * scale), Math.ceil((boxHeight + pad * 2) * scale))
  const sctx = sprite.getContext('2d')
  sctx.scale(scale, scale)
  sctx.translate(pad, pad)
  paint(sctx)
  cache.set(key, sprite)
  return sprite
}

/** Stamps a cached sprite so its box's top-left lands on (x, y). */
function stamp(ctx, sprite, scale, x, y, pad, sx = 1, sy = 1) {
  ctx.drawImage(sprite, x - pad * sx, y - pad * sy, (sprite.width / scale) * sx, (sprite.height / scale) * sy)
}

function colorKey(colors) {
  return `${colors.body}|${colors.stripe ?? ''}|${colors.accent ?? ''}|${colors.patch ?? ''}`
}

/**
 * Draws a car centred on x, with its top edge at y, at the given size.
 * `colors` is a body colour string or a { body, stripe, accent, patch }
 * palette. `frame` animates the tyre treads.
 */
export function drawCar(ctx, model, colors, x, y, width, height, frame = 0) {
  const palette = typeof colors === 'string' ? { body: colors } : colors
  const f = ((frame % TREAD_FRAMES) + TREAD_FRAMES) % TREAD_FRAMES
  const scale = pixelScaleOf(ctx)
  const { width: W, height: H } = CAR_BOX
  // Size the sprite for the size it will be shown at, so it stays sharp.
  const sx = width / W
  const sy = height / H
  const spriteScale = scale * Math.max(sx, sy)
  const sprite = getSprite(`car:${model}:${colorKey(palette)}:${f}`, spriteScale, W, H, CAR_PAD, (sctx) =>
    paintCar(sctx, model, palette, f),
  )
  ctx.drawImage(
    sprite,
    x - width / 2 - CAR_PAD * sx,
    y - CAR_PAD * sy,
    (sprite.width / spriteScale) * sx,
    (sprite.height / spriteScale) * sy,
  )
}

/** Draws a racer (see config/racers.js) centred on x, top edge at y. */
export function drawRacer(ctx, racer, x, y, width, height, frame = 0) {
  drawCar(ctx, racer.model, racer.colors, x, y, width, height, frame)
}

/** Draws a scenery item (tree, bush, rock) with its top-left at (x, y). */
export function drawScenery(ctx, kind, x, y) {
  const size = SCENERY[kind]
  const scale = pixelScaleOf(ctx)
  const sprite = getSprite(`scenery:${kind}`, scale, size.width, size.height, SCENERY_PAD, (sctx) =>
    paintScenery(sctx, kind),
  )
  stamp(ctx, sprite, scale, x, y, SCENERY_PAD)
}
