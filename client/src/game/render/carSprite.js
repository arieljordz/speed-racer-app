// Placeholder pixel-art car, drawn from a character map so it can be
// replaced by real sprites later without touching game logic.
//
// Each character is one sprite pixel; the car faces up (front = top row).
//   B body   D body shade   W windshield   T tyre   L headlight   R tail light
const CAR_MAP = [
  '...LBBL...',
  '..BBBBBB..',
  'TTBBBBBBTT',
  'TTBDDDDBTT',
  '.BBWWWWBB.',
  '.BWWWWWWB.',
  '.BBBBBBBB.',
  '.BDBBBBDB.',
  '.BDBBBBDB.',
  '.BBBBBBBB.',
  '.BBWWWWBB.',
  'TTBBBBBBTT',
  'TTBDDDDBTT',
  '.BBBBBBBB.',
  '.RBBBBBBR.',
  '..BBBBBB..',
]

export const CAR_SPRITE_WIDTH = CAR_MAP[0].length
export const CAR_SPRITE_HEIGHT = CAR_MAP.length

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16)
  const r = Math.round(((n >> 16) & 255) * factor)
  const g = Math.round(((n >> 8) & 255) * factor)
  const b = Math.round((n & 255) * factor)
  return `rgb(${r}, ${g}, ${b})`
}

function paletteFor(bodyColor) {
  return {
    B: bodyColor,
    D: shade(bodyColor, 0.65),
    W: '#1b2433',
    T: '#111111',
    L: '#fff6b0',
    R: '#ff3b3b',
  }
}

const cache = new Map()

/**
 * Returns an offscreen canvas holding the car sprite at 1 canvas pixel per
 * sprite pixel. Drawn scaled with image smoothing off, it stays crisp.
 */
export function getCarSprite(bodyColor) {
  let sprite = cache.get(bodyColor)
  if (sprite) return sprite

  sprite = document.createElement('canvas')
  sprite.width = CAR_SPRITE_WIDTH
  sprite.height = CAR_SPRITE_HEIGHT
  const ctx = sprite.getContext('2d')
  const palette = paletteFor(bodyColor)
  CAR_MAP.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = palette[row[x]]
      if (!color) continue
      ctx.fillStyle = color
      ctx.fillRect(x, y, 1, 1)
    }
  })
  cache.set(bodyColor, sprite)
  return sprite
}

/** Draws a car centred on x, with its top edge at y, at the given size. */
export function drawCar(ctx, bodyColor, x, y, width, height) {
  ctx.drawImage(getCarSprite(bodyColor), Math.round(x - width / 2), Math.round(y), width, height)
}
