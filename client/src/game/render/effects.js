import { COLORS, EFFECTS } from '../config/gameConfig.js'

/**
 * Pixel burst marking a collision. `progress` runs 0..1 over the crash
 * animation: the burst grows quickly, then flickers and leaves smoke.
 */
export function drawCrash(ctx, x, y, progress, time) {
  const cx = Math.round(x)
  const cy = Math.round(y)
  const grow = Math.min(1, progress * 4)
  const reach = Math.round(4 + 8 * grow)
  const ray = 3
  // Alternate colours every 0.08 s for a flicker; settle once finished.
  const flip = progress < 1 && Math.floor(time / 0.08) % 2 === 1
  const outer = flip ? COLORS.crashInner : COLORS.crashOuter
  const inner = flip ? COLORS.crashOuter : COLORS.crashInner

  if (progress > 0.3) {
    // Smoke puffs drifting up from the wreck.
    const rise = Math.round((progress - 0.3) * 14)
    ctx.fillStyle = COLORS.crashSmoke
    ctx.fillRect(cx - 6, cy - 12 - rise, 5, 5)
    ctx.fillRect(cx + 2, cy - 16 - rise, 4, 4)
  }

  ctx.fillStyle = outer
  // Horizontal and vertical rays.
  ctx.fillRect(cx - reach, cy - 1, reach * 2, ray)
  ctx.fillRect(cx - 1, cy - reach, ray, reach * 2)
  // Diagonal blobs.
  const d = Math.round(reach * 0.65)
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    ctx.fillRect(cx + sx * d - 2, cy + sy * d - 2, 4, 4)
  }
  ctx.fillStyle = inner
  const core = Math.round(3 + 3 * grow)
  ctx.fillRect(cx - core, cy - core, core * 2, core * 2)
}

/** "+10" style score popup rising and fading over its lifetime. */
export function drawPopup(ctx, popup) {
  const t = popup.age / EFFECTS.popupDuration
  const x = Math.round(popup.x)
  const y = Math.round(popup.y - EFFECTS.popupRise * t)
  ctx.globalAlpha = Math.max(0, 1 - t * t)
  ctx.font = 'bold 8px ui-monospace, monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = COLORS.popupShadow
  ctx.fillText(popup.text, x + 1, y + 1)
  ctx.fillStyle = COLORS.popup
  ctx.fillText(popup.text, x, y)
  ctx.globalAlpha = 1
}

/** Screen-shake offset for the moment of impact; zero once it has settled. */
export function shakeOffset(time) {
  if (time >= EFFECTS.shakeDuration) return [0, 0]
  const amplitude = EFFECTS.shakeAmplitude * (1 - time / EFFECTS.shakeDuration)
  return [Math.round(amplitude * Math.sin(time * 90)), Math.round(amplitude * Math.cos(time * 71))]
}
