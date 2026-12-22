import { BufferAttribute, BufferGeometry, Color } from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

const CREASE_ANGLE = 0.7

/**
 * Collects simple solids into one geometry, so a whole car is one draw
 * call. Every part has a colour *name*; colors() turns names into real
 * colours, so cars that differ only in paint share all the heavy data.
 *
 * Each vertex also gets an `outlineNormal`, averaged over the faces that
 * meet there. The outline material pushes vertices along it; the normal
 * used for lighting would tear the outline open at sharp corners.
 */
export class PartBuilder {
  constructor() {
    this.positions = []
    this.normals = []
    this.outlines = []
    this.ranges = []
  }

  /** Adds a Three.js geometry in a colour, optionally shaded (0..1). */
  add(geometry, color, shade = 1) {
    const source = geometry.index ? geometry.toNonIndexed() : geometry
    const creased = toCreasedNormals(source, CREASE_ANGLE)
    const position = creased.getAttribute('position').array
    const normal = creased.getAttribute('normal').array
    const outline = averagedNormals(position, normal)
    for (let i = 0; i < position.length; i++) {
      this.positions.push(position[i])
      this.normals.push(normal[i])
      this.outlines.push(outline[i])
    }
    this.ranges.push({ count: position.length / 3, color, shade })
    return this
  }

  /** A box between two corners. */
  box([x0, y0, z0], [x1, y1, z1], color, shade) {
    const hw = (x1 - x0) / 2
    const bevel = Math.min(0.3, hw * 0.4, (y1 - y0) * 0.4)
    return this.loft(
      [z0, z1].map((z) => ({ z, x: (x0 + x1) / 2, bottom: hw, top: hw, y0, y1, bevel })),
      color,
      shade,
    )
  }

  /**
   * A solid made of cross-sections along z, front to back. Each section is
   * { z, x?, bottom, top, y0, y1, bevel }: half-widths at the bottom and
   * the top, the heights, and how much the top edges are rounded.
   */
  loft(sections, color, shade) {
    return this.add(loftGeometry(sections), color, shade)
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3))
    geometry.setAttribute('outlineNormal', new BufferAttribute(new Float32Array(this.outlines), 3))
    geometry.userData.ranges = this.ranges
    return geometry
  }
}

/** A copy of `geometry` painted with `palette`; shares the heavy data. */
export function painted(geometry, palette = {}) {
  const copy = new BufferGeometry()
  for (const name of ['position', 'normal', 'outlineNormal']) copy.setAttribute(name, geometry.getAttribute(name))
  const array = new Float32Array(geometry.getAttribute('position').count * 3)
  const color = new Color()
  let offset = 0
  for (const range of geometry.userData.ranges) {
    color.set(palette[range.color] ?? range.color).multiplyScalar(range.shade)
    for (let i = 0; i < range.count; i++, offset += 3) color.toArray(array, offset)
  }
  copy.setAttribute('color', new BufferAttribute(array, 3))
  return copy
}

function ring({ x = 0, bottom, top, y0, y1, bevel }) {
  const b = Math.min(bevel, top * 0.9, Math.max(0, y1 - y0) * 0.9)
  const cut = b * 0.293 // 1 - cos 45°: one extra point rounds the edge
  return [
    [x - bottom, y0],
    [x - top, y1 - b],
    [x - top + cut, y1 - cut],
    [x - top + b, y1],
    [x + top - b, y1],
    [x + top - cut, y1 - cut],
    [x + top, y1 - b],
    [x + bottom, y0],
  ]
}

export function loftGeometry(sections) {
  const rings = sections.map((s) => ring(s).map(([x, y]) => [x, y, s.z]))
  const out = []
  const tri = (a, b, c) => out.push(...a, ...b, ...c)
  for (let i = 0; i < rings.length - 1; i++) {
    const front = rings[i]
    const back = rings[i + 1]
    for (let j = 0; j < front.length; j++) {
      const k = (j + 1) % front.length
      tri(front[j], back[j], back[k])
      tri(front[j], back[k], front[k])
    }
  }
  const first = rings[0]
  const last = rings[rings.length - 1]
  for (let j = 1; j < first.length - 1; j++) {
    tri(first[0], first[j], first[j + 1])
    tri(last[0], last[j + 1], last[j])
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(out), 3))
  geometry.computeVertexNormals()
  return geometry
}

function averagedNormals(position, normal) {
  const sums = new Map()
  const keyAt = (i) => `${Math.round(position[i] * 100)},${Math.round(position[i + 1] * 100)},${Math.round(position[i + 2] * 100)}`
  for (let i = 0; i < position.length; i += 3) {
    const key = keyAt(i)
    let entry = sums.get(key)
    if (!entry) sums.set(key, (entry = { x: 0, y: 0, z: 0, seen: new Set() }))
    // Count each facing once, however many triangles share it.
    const facing = `${normal[i].toFixed(1)},${normal[i + 1].toFixed(1)},${normal[i + 2].toFixed(1)}`
    if (entry.seen.has(facing)) continue
    entry.seen.add(facing)
    entry.x += normal[i]
    entry.y += normal[i + 1]
    entry.z += normal[i + 2]
  }
  const out = new Float32Array(position.length)
  for (let i = 0; i < position.length; i += 3) {
    const { x, y, z } = sums.get(keyAt(i))
    const length = Math.hypot(x, y, z) || 1
    out[i] = x / length
    out[i + 1] = y / length
    out[i + 2] = z / length
  }
  return out
}
