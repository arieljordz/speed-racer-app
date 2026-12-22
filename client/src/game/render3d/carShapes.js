// 3D versions of the cars in render/sprites.js. The plan view (widths,
// windows, liveries) comes from the same CAR_MODELS data as the 2D art, so
// the two always match; this file only adds heights.
//
// Car space: x across (0 = centre), y up from the road, z along the car
// from -16 (nose, facing away from the camera) to 16 (tail).

import { CylinderGeometry } from 'three'
import { CAR_BOX, CAR_MODELS } from '../render/sprites.js'
import { PartBuilder } from './PartBuilder.js'

const HALF = CAR_BOX.height / 2
const GLASS = '#2b3f60'
const TRIM = '#2a2e38'
const LAMP = '#ff4545'
const HEADLIGHT = '#fff3b0'
const ROOF_LIGHT = '#ffb020'
const PLATE = '#f2f2f2'
const DARK = '#141821'

export const WHEEL = { radius: 3.1, width: 3, z: [8 - HALF, 24 - HALF] }

//   deck    height of the body's top edge: [car-box Y, height] points
//   roof    height of the roof
//   solid   the cabin is bodywork with windows set in, not all glass (van)
const HEIGHTS = {
  nova: { deck: [[0, 3.6], [8, 5.6], [25, 6.4], [32, 6.2]], roof: 10 },
  gus: { deck: [[0, 6.6], [8, 7.2], [32, 7.2]], roof: 13 },
  vega: { deck: [[0, 3.8], [9, 5.8], [24, 6.4], [32, 5]], roof: 10.4 },
  ironsides: { deck: [[0, 5.4], [12, 6.6], [32, 6.4]], roof: 10.8 },
  sedan: { deck: [[0, 5], [8, 6.2], [24, 6.6], [32, 6]], roof: 11.2 },
  van: { deck: [[0, 5.6], [4, 7.4], [32, 7.4]], roof: 15, solid: true },
  pickup: { deck: [[0, 6.2], [7, 7], [32, 7]], roof: 12.6 },
}
const FLOOR = 1.7

/** Height of a model's roof above the road. */
export const roofHeight = (model) => (HEIGHTS[model] ?? HEIGHTS.sedan).roof

function along(points, y) {
  if (y <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [y1, h1] = points[i]
    if (y > y1) continue
    const [y0, h0] = points[i - 1]
    return h0 + ((h1 - h0) * (y - y0)) / (y1 - y0)
  }
  return points[points.length - 1][1]
}

/** Half-width of the body at car-box Y, rounded at the nose and tail. */
function halfWidth(m, y) {
  const inset = (r, t) => (t >= r ? 0 : r - Math.sqrt(r * r - (r - t) * (r - t)))
  return m.bodyW / 2 - Math.max(inset(m.front, y), inset(m.back * 0.6, CAR_BOX.height - y))
}

/** Builds one car model's geometry (unpainted; see painted()). */
export function buildCar(modelName) {
  const name = CAR_MODELS[modelName] ? modelName : 'sedan'
  const m = CAR_MODELS[name]
  const h = HEIGHTS[name]
  const parts = new PartBuilder()
  const deck = (y) => along(h.deck, y)
  const z = (y) => y - HALF
  const w = m.bodyW / 2

  // Body: sections packed closer together where the corners curve.
  const stations = new Set([0.5, 31.5, ...h.deck.map(([y]) => Math.min(31.5, Math.max(0.5, y)))])
  for (let i = 1; i <= 5; i++) {
    stations.add(0.5 + (m.front * i * i) / 25)
    stations.add(31.5 - (m.back * 0.6 * i * i) / 25)
  }
  parts.loft(
    [...stations]
      .sort((a, b) => a - b)
      .map((y) => {
        const hw = Math.max(0.6, halfWidth(m, y - 0.5 + (y > 16 ? 1 : 0)))
        return { z: z(y), bottom: hw, top: hw, y0: FLOOR, y1: deck(y), bevel: 1.3 }
      }),
    'body',
  )

  // A strip painted on the deck (hood and boot) and the roof.
  const cabinStart = m.windshield[0]
  const cabinEnd = m.rearWindow ? m.rearWindow[1] : m.roof[1]
  const strip = (x, half, color, from = 0.9, to = 31.4) => {
    const lay = (a, b, height) => {
      if (b - a < 0.5) return
      const cuts = [a, ...h.deck.map(([y]) => y).filter((y) => y > a && y < b), b]
      parts.loft(cuts.map((y) => ({ z: z(y), x, bottom: half, top: half, y0: height(y) - 0.3, y1: height(y) + 0.12, bevel: 0 })), color)
    }
    lay(from, Math.min(to, cabinStart), deck)
    lay(Math.max(from, m.roof[0]), Math.min(to, m.roof[1]), () => h.roof + 0.7)
    if (!m.bed) lay(Math.max(from, cabinEnd), to, deck)
  }

  // Cabin: slopes up the windshield, along the roof, down the rear window.
  const roofHalf = w - 2.7
  const baseHalf = w - 1.3
  const cabin = [
    { y: m.windshield[0], up: 0.02 },
    { y: m.windshield[1], up: 1 },
    { y: m.roof[1], up: 1 },
  ]
  if (m.rearWindow) cabin.push({ y: m.rearWindow[1], up: 0.02 })
  parts.loft(
    cabin.map(({ y, up }) => {
      const base = deck(y) - 0.6
      return {
        z: z(y),
        bottom: baseHalf,
        top: h.solid ? baseHalf : baseHalf + (roofHalf - baseHalf) * up,
        y0: base,
        y1: base + 0.6 + (h.roof - base - 0.6) * up,
        bevel: h.solid ? 1 : 0.4,
      }
    }),
    h.solid ? 'body' : GLASS,
  )
  if (h.solid) {
    // Van: windshield, cab windows and the two rear door windows.
    const [a, b] = m.windshield
    parts.loft(
      [
        { z: z(a) - 0.3, bottom: baseHalf - 1, top: baseHalf - 1, y0: deck(a), y1: deck(a) + 0.3, bevel: 0 },
        { z: z(b) - 0.3, bottom: baseHalf - 1, top: baseHalf - 1, y0: h.roof - 2, y1: h.roof - 0.4, bevel: 0 },
      ],
      GLASS,
    )
    for (const side of [-1, 1]) {
      const x = side * baseHalf
      parts.box([x - 0.25, 9, z(9)], [x + 0.25, 13, z(15)], GLASS)
      parts.box([side * 3.1 - 2.4, 9.2, z(m.roof[1]) - 0.2], [side * 3.1 + 2.4, 13.2, z(m.roof[1]) + 0.3], GLASS)
    }
  } else {
    // Roof panel, and pillars that frame the glass.
    parts.loft(
      [m.roof[0] - 0.3, m.roof[1] + 0.3].map((y) => ({ z: z(y), bottom: roofHalf + 0.35, top: roofHalf + 0.35, y0: h.roof - 0.4, y1: h.roof + 0.7, bevel: 0.6 })),
      'body',
    )
    const middle = (m.roof[0] + m.roof[1]) / 2
    for (const side of [-1, 1]) {
      const base = deck(middle)
      parts.loft(
        [middle - 0.7, middle + 0.7].map((y) => ({ z: z(y), bottom: 0.4, top: 0.4, x: side * ((roofHalf + baseHalf) / 2), y0: base - 0.5, y1: h.roof, bevel: 0 })),
        'body',
        0.85,
      )
    }
  }

  if (m.centreStripe) strip(0, 1.6, 'stripe')
  if (m.pinstripes) for (const side of [-1, 1]) strip(side * (w - 2.7), 0.45, 'stripe', 4, 28.5)
  if (m.twinStripes) for (const side of [-1, 1]) strip(side * 2.7, 0.9, 'stripe')
  if (m.roofBand) {
    const [a, b] = m.roofBand
    parts.box([-roofHalf, h.roof, z(a)], [roofHalf, h.roof + 0.95, z(b)], 'accent')
  }
  if (m.roofRibs) for (let y = 11; y < 29; y += 4) parts.box([-baseHalf + 1.5, h.roof - 0.2, z(y)], [baseHalf - 1.5, h.roof + 0.4, z(y + 1.2)], 'body', 0.85)

  if (m.bed) {
    // Open load bed: dark floor inside raised sides and a tailgate.
    const [a, b] = m.bed
    const top = deck(a) + 2.2
    const rim = 'rim'
    parts.box([-w + 1.6, deck(a) - 0.4, z(a)], [w - 1.6, deck(a) + 0.15, z(b)], TRIM)
    for (const side of [-1, 1]) {
      const x = side * (w - 1)
      parts.box([x - 0.7, deck(a) - 0.5, z(a) + 0.2], [x + 0.7, top, z(b) + 0.6], rim)
    }
    parts.box([-w + 1.2, deck(a) - 0.5, z(b) - 0.4], [w - 1.2, top, z(b) + 0.9], rim)
    if (m.patches) parts.box([-4, deck(a), z(a) + 2], [1, deck(a) + 2, z(a) + 5], 'patch')
  }
  if (m.patches) {
    parts.box([0.5, deck(4) - 0.3, z(2)], [5, deck(4) + 0.25, z(6)], 'patch')
    parts.box([-w + 1.2, 3.2, 15.2], [-w + 5.4, 5.6, 15.75], 'patch')
  }
  if (m.lightBar) {
    const [a] = m.lightBar
    parts.box([-w + 3, h.roof + 0.5, z(a) - 0.4], [w - 3, h.roof + 2, z(a) + 0.9], ROOF_LIGHT)
  }
  if (m.scoops) parts.box([-1.7, deck(5) - 0.3, z(3.5)], [1.7, deck(5) + 1.5, z(9)], TRIM)
  if (m.stars) for (const side of [-1, 1]) parts.add(starGeometry(1.9, side * (w - 3.2), deck(6.4) + 0.2, z(6.4)), 'accent')

  // Lights. The camera sees the back, so the tail lamps are big.
  for (const side of [-1, 1]) {
    const lampX = side * (w - 2.6)
    parts.box([lampX - 1.5, 3.9, 15.2], [lampX + 1.5, 5.5, 15.9], LAMP)
    const headX = side * (halfWidth(m, 2.2) - 1.4)
    parts.box([headX - 1.1, 2.9, z(1.4)], [headX + 1.1, Math.min(4.6, deck(2)), z(2.6)], HEADLIGHT)
  }
  if (!m.patches) parts.box([-1.7, 3.3, 15.3], [1.7, 4.6, 15.8], PLATE)
  parts.box([-w + 0.8, 1.5, 14.8], [w - 0.8, 3, m.bumper ? 16.4 : 15.9], TRIM)

  if (m.spoiler) {
    const y = deck(30)
    for (const side of [-1, 1]) parts.box([side * 4 - 0.5, y - 0.4, z(29)], [side * 4 + 0.5, y + 2.4, z(30.4)], TRIM)
    parts.box([-w - 0.7, y + 2.1, z(28)], [w + 0.7, y + 3.2, z(31.4)], TRIM)
  }

  // Racers carry a white roof roundel that traffic never has.
  if (m.racer) {
    const y = (Math.max(m.roof[0], m.roofBand?.[1] ?? 0) + m.roof[1]) / 2
    disc(parts, 3, h.roof + 0.95, z(y), DARK)
    disc(parts, 2.4, h.roof + 1.1, z(y), '#ffffff')
  }
  return parts.build()
}

/** The bed's rim uses the accent colour, or a shade of the body. */
export function carPalette(colors) {
  return {
    body: colors.body,
    stripe: colors.stripe ?? '#ffffff',
    accent: colors.accent ?? colors.stripe ?? '#ffffff',
    patch: colors.patch ?? colors.body,
    rim: colors.accent ?? colors.body,
  }
}

/** Rolls about x. The painted treads and spokes make the turning visible. */
export function buildWheel() {
  const parts = new PartBuilder()
  const { radius, width } = WHEEL
  const lengthwise = (geometry) => geometry.rotateZ(Math.PI / 2)
  parts.add(lengthwise(new CylinderGeometry(radius, radius, width, 14)), '#1d2027')
  parts.add(lengthwise(new CylinderGeometry(radius * 0.55, radius * 0.55, width + 0.3, 8)), '#c3c8d0')
  for (let i = 0; i < 6; i++) {
    const tread = new PartBuilder().box([-width / 2 + 0.2, radius - 0.3, -0.35], [width / 2 - 0.2, radius + 0.12, 0.35], '#5b6170').build()
    parts.add(tread.rotateX((i * Math.PI) / 3), '#5b6170')
  }
  return parts.build()
}

function disc(parts, radius, y, z, color) {
  parts.add(new CylinderGeometry(radius, radius, 0.4, 18).translate(0, y - 0.2, z), color)
}

function starGeometry(radius, x, y, z) {
  // A five-pointed star, as a cylinder whose rim alternates in and out.
  const geometry = new CylinderGeometry(radius, radius, 0.3, 10)
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const px = position.getX(i)
    const pz = position.getZ(i)
    const r = Math.hypot(px, pz)
    if (r < 0.01) continue
    const point = Math.round((Math.atan2(px, pz) / (Math.PI * 2)) * 10)
    if (point % 2 === 0) continue
    position.setX(i, px * 0.45)
    position.setZ(i, pz * 0.45)
  }
  return geometry.rotateY(Math.PI).translate(x, y, z)
}
