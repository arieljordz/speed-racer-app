// Original pixel-art sprites, drawn from character maps so they need no
// image files (and work offline). Each character is one sprite pixel; a
// '.' is transparent. Cars face up (front = top row); we see enemy cars
// from behind, so their tail lights are on the bottom row.
//
// Palette keys:
//   B body   D body shade   S stripe   W glass   T tyre   K dark trim
//   L headlight   R tail light
//   A accent   P patch   Y roof light   O roundel (racers only)
//   G leaf   H leaf highlight   N leaf shadow   F flower

export const CAR_MAPS = {
  // --- Racers (the player's car; see config/racers.js) ---
  // Every racer carries a white roof roundel (O, framed by dark trim) that
  // traffic never has, so your own car is easy to spot.

  // Nova: low sports car with a centre stripe, star flecks and a spoiler.
  nova: [
    '...LBBL...',
    '..BBSSBB..',
    'TTBASSABTT',
    'TTBDSSDBTT',
    '.BBWWWWBB.',
    '.BWWWWWWB.',
    '.BBBSSBBB.',
    '.BDKOOKDB.',
    '.BDKOOKDB.',
    '.BBBSSBBB.',
    '.BBWWWWBB.',
    'TTBBSSBBTT',
    'TTBDSSDBTT',
    '.BBBSSBBB.',
    'KKKKKKKKKK',
    '.RK....KR.',
  ],
  // Gus: boxy pickup with a roof light bar, a tool bed and patched panels.
  gus: [
    '.LBBBBBBL.',
    '.BBBBBBBB.',
    'TBBBBPPBBT',
    'TBDDDDDDBT',
    '.BWWWWWWB.',
    '.BYYYYYYB.',
    '.BBKOOKBB.',
    '.BBKOOKBB.',
    '.BAAAAAAB.',
    '.BAKKKKAB.',
    'TBAKDDKABT',
    'TBAKKKKABT',
    '.BAAAAAAB.',
    '.PPBBBBBB.',
    '.RBBBBBBR.',
    '..KKKKKK..',
  ],
  // Vega: rounded coupe with twin pinstripes and a tapered tail.
  vega: [
    '...LBBL...',
    '..BBBBBB..',
    'TBSBBBBSBT',
    'TBSDDDDSBT',
    '.BSWWWWSB.',
    '.BWWWWWWB.',
    '.BSBBBBSB.',
    '.BSKOOKSB.',
    '.BSKOOKSB.',
    '.BSBBBBSB.',
    '.BSWWWWSB.',
    'TBSBBBBSBT',
    'TBBDDDDBBT',
    '..BBBBBB..',
    '..RBBBBR..',
    '...BBBB...',
  ],
  // Ironsides: long-hood muscle car with twin stripes, hood scoops and a
  // gold roof band.
  ironsides: [
    '.LBBBBBBL.',
    '.BBSBBSBB.',
    'TBBSKKSBBT',
    'TBBSKKSBBT',
    '.BBSBBSBB.',
    '.BDSDDSDB.',
    '.BWWWWWWB.',
    '.BAAAAAAB.',
    '.BBKOOKBB.',
    '.BBKOOKBB.',
    '.BWWWWWWB.',
    'TBBSBBSBBT',
    'TBBSBBSBBT',
    '.BDSDDSDB.',
    'KKKKKKKKKK',
    '.RR....RR.',
  ],

  // --- Traffic ---
  sedan: [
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
  ],
  van: [
    '.LBBBBBBL.',
    '.BBBBBBBB.',
    'TBWWWWWWBT',
    'TBWWWWWWBT',
    '.BBBBBBBB.',
    '.BDDDDDDB.',
    '.BBBBBBBB.',
    '.BBBBBBBB.',
    '.BDDDDDDB.',
    '.BBBBBBBB.',
    'TBBBBBBBBT',
    'TBBBBBBBBT',
    '.BBBBBBBB.',
    '.BDDDDDDB.',
    '.BBBBBBBB.',
    '.RBBBBBBR.',
  ],
  pickup: [
    '..LBBBBL..',
    '.BBBBBBBB.',
    'TBBWWWWBBT',
    'TBWWWWWWBT',
    '.BBBBBBBB.',
    '.BBBBBBBB.',
    '.BBWWWWBB.',
    '.BBBBBBBB.',
    '.BKKKKKKB.',
    '.BKDDDDKB.',
    'TBKDDDDKBT',
    'TBKKKKKKBT',
    '.BKKKKKKB.',
    '.BBBBBBBB.',
    '.RBBBBBBR.',
    '..BBBBBB..',
  ],
}

export const ENEMY_MODELS = ['sedan', 'van', 'pickup']

export const SCENERY_MAPS = {
  // Tree canopy seen from above.
  tree: [
    '...GGGGG....',
    '..GHHGGGGG..',
    '.GHHGGGGGGG.',
    'GGHGGGGGGGNG',
    'GGGGGGGHGGNG',
    'GGGGGGHHGGNG',
    'GGGGGGGGGNNG',
    '.GGGGGGGGNN.',
    '.GNGGGGGNNN.',
    '..GNNNNNNN..',
    '....NNNN....',
  ],
  bush: [
    '.GGGG.GGG.',
    'GHHGGGHHGG',
    'GGGFGGGGNG',
    'GGGGGGGFNG',
    '.NNNG.NNN.',
  ],
}

const SCENERY_PALETTE = {
  G: '#2f7d3b',
  H: '#4fae57',
  N: '#1f5a2b',
  F: '#f2d64b',
}

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16)
  const r = Math.round(((n >> 16) & 255) * factor)
  const g = Math.round(((n >> 8) & 255) * factor)
  const b = Math.round((n & 255) * factor)
  return `rgb(${r}, ${g}, ${b})`
}

function carPalette(bodyColor, { stripe = '#ffffff', accent = stripe, patch = shade(bodyColor, 0.8) } = {}) {
  return {
    B: bodyColor,
    D: shade(bodyColor, 0.65),
    S: stripe,
    A: accent,
    P: patch,
    Y: '#ffb020',
    O: '#ffffff',
    W: '#1b2433',
    T: '#111111',
    K: '#262626',
    L: '#fff6b0',
    R: '#ff3b3b',
  }
}

const cache = new Map()

/** Renders a character map to a small offscreen canvas, once. */
function getSprite(key, map, palette) {
  let sprite = cache.get(key)
  if (sprite) return sprite

  sprite = document.createElement('canvas')
  sprite.width = map[0].length
  sprite.height = map.length
  const ctx = sprite.getContext('2d')
  map.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = palette[row[x]]
      if (!color) continue
      ctx.fillStyle = color
      ctx.fillRect(x, y, 1, 1)
    }
  })
  cache.set(key, sprite)
  return sprite
}

/** Draws a car centred on x, with its top edge at y, at the given size. */
export function drawCar(ctx, model, bodyColor, x, y, width, height) {
  const map = CAR_MAPS[model] ?? CAR_MAPS.sedan
  const sprite = getSprite(`car:${model}:${bodyColor}`, map, carPalette(bodyColor))
  ctx.drawImage(sprite, Math.round(x - width / 2), Math.round(y), width, height)
}

/**
 * Draws a racer (see config/racers.js) centred on x, with its top edge at
 * y, at the given size.
 */
export function drawRacer(ctx, racer, x, y, width, height) {
  const map = CAR_MAPS[racer.model] ?? CAR_MAPS.nova
  const sprite = getSprite(`racer:${racer.id}`, map, carPalette(racer.colors.body, racer.colors))
  ctx.drawImage(sprite, Math.round(x - width / 2), Math.round(y), width, height)
}

/** Draws a scenery sprite (tree, bush) at 1 world unit per sprite pixel. */
export function drawScenery(ctx, kind, x, y) {
  const map = SCENERY_MAPS[kind]
  const sprite = getSprite(`scenery:${kind}`, map, SCENERY_PALETTE)
  ctx.drawImage(sprite, Math.round(x), Math.round(y))
}

export function scenerySize(kind) {
  const map = SCENERY_MAPS[kind]
  return { width: map[0].length, height: map.length }
}
