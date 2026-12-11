/**
 * Axis-aligned bounding-box overlap. Boxes are { x, y, width, height }
 * with a top-left origin. Boxes that only touch edges do not overlap, so
 * a pixel-perfect near miss is not a crash.
 */
export function boxesOverlap(a, b) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}
