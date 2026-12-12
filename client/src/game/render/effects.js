import { COLORS, EFFECTS, ROAD, WORLD } from '../config/gameConfig.js'
import { hash01 } from './roadArt.js'

function starPath(ctx, cx, cy, outer, inner, points, rotation) {
  ctx.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = rotation + (i * Math.PI) / points
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
  }
  ctx.closePath()
}

/**
 * Brake lights: two glowing red lamps at the back of a car, drawn over the
 * car sprite while braking. x is the car's centre, y its top edge.
 */
export function drawBrakeLights(ctx, x, y, width, height) {
  const lampY = y + height - 3
  ctx.save()
  ctx.fillStyle = 'rgba(255, 60, 40, 0.35)'
  ctx.beginPath()
  ctx.ellipse(x - width / 2 + 4, lampY + 1, 4, 3, 0, 0, Math.PI * 2)
  ctx.ellipse(x + width / 2 - 4, lampY + 1, 4, 3, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = COLORS.brakeLight
  ctx.fillRect(x - width / 2 + 2.5, lampY, 3, 2)
  ctx.fillRect(x + width / 2 - 5.5, lampY, 3, 2)
  ctx.restore()
}

/**
 * Cartoon "poof" marking a collision. `progress` runs 0..1 over the crash
 * animation: a spiky star bursts out, puffy smoke rises and a few loose
 * bolts bounce away.
 */
export function drawCrash(ctx, x, y, progress, time) {
  const grow = Math.min(1, progress * 5)
  // A little overshoot makes the burst pop.
  const pop = grow < 1 ? grow * 1.15 : 1.15 - Math.min(0.15, (progress - 0.2) * 0.5)
  const reach = 13 * pop
  ctx.lineJoin = 'round'

  // Smoke clouds drifting up and growing.
  if (progress > 0.15) {
    const p = (progress - 0.15) / 0.85
    ctx.globalAlpha = Math.max(0, 1 - p * 0.8)
    for (let i = 0; i < 3; i++) {
      const cx = x + (i - 1) * 6
      const cy = y - 6 - p * (14 + i * 4)
      const r = 3 + p * (3 + i)
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.fillStyle = COLORS.crashSmoke
      ctx.fill()
      ctx.lineWidth = 0.8
      ctx.strokeStyle = COLORS.crashSmokeOutline
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }

  // Burst star: orange outside, yellow inside, slowly turning.
  const rotation = time * 1.5
  starPath(ctx, x, y, reach, reach * 0.55, 8, rotation)
  ctx.fillStyle = COLORS.crashOuter
  ctx.fill()
  ctx.lineWidth = 1.1
  ctx.strokeStyle = COLORS.outline
  ctx.stroke()
  starPath(ctx, x, y, reach * 0.55, reach * 0.3, 8, rotation + 0.2)
  ctx.fillStyle = COLORS.crashInner
  ctx.fill()

  // Bolts flying out and bouncing.
  ctx.fillStyle = COLORS.crashBolt
  ctx.strokeStyle = COLORS.outline
  ctx.lineWidth = 0.5
  for (let i = 0; i < 3; i++) {
    const dir = i - 1 || 0.3
    const bx = x + dir * progress * 18
    const by = y - Math.abs(Math.sin(progress * Math.PI * 2.5 + i)) * 9 * (1 - progress) + progress * 6
    ctx.beginPath()
    ctx.arc(bx, by, 1.2, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
}

/** Springy "+10" popup: pops up big, settles, rises and fades. */
export function drawPopup(ctx, popup) {
  const t = popup.age / EFFECTS.popupDuration
  const y = popup.y - EFFECTS.popupRise * t
  // Ease-out-back for the first quarter, then hold at full size.
  const s = t < 0.25 ? 1 + 2.70158 * Math.pow(t / 0.25 - 1, 3) + 1.70158 * Math.pow(t / 0.25 - 1, 2) : 1
  ctx.save()
  ctx.translate(popup.x, y)
  ctx.scale(Math.max(0.01, s), Math.max(0.01, s))
  ctx.globalAlpha = Math.max(0, 1 - t * t)
  // Bungee matches the HUD; the fallbacks cover the moment before it loads.
  ctx.font = '8px Bungee, "Trebuchet MS", "Arial Rounded MT Bold", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 2.4
  ctx.strokeStyle = COLORS.popupShadow
  ctx.strokeText(popup.text, 0, 0)
  ctx.fillStyle = COLORS.popup
  ctx.fillText(popup.text, 0, 0)
  ctx.restore()
}

/**
 * Spark burst where two racers bump: lighter and quicker than a crash, so
 * the two never look alike. `progress` runs 0..1 over bumpDuration: a
 * white ring flashes out, a small star pops and shrinks, and sparks fly
 * sideways.
 */
export function drawBump(ctx, x, y, progress, time) {
  const fade = 1 - progress
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // Flash ring.
  ctx.globalAlpha = fade * 0.9
  ctx.beginPath()
  ctx.arc(x, y, 3 + progress * 11, 0, Math.PI * 2)
  ctx.lineWidth = 1.6 * fade + 0.3
  ctx.strokeStyle = COLORS.bumpFlash
  ctx.stroke()

  // Sparks: short dashes flying out, mostly sideways (cars meet side on).
  ctx.globalAlpha = fade
  ctx.strokeStyle = COLORS.crashInner
  ctx.lineWidth = 1.2
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? -1 : 1
    const spread = ((i % 3) - 1) * 0.45
    const dx = side * Math.cos(spread)
    const dy = Math.sin(spread)
    const r1 = 4 + progress * 12
    const r2 = r1 + 4 * fade
    ctx.beginPath()
    ctx.moveTo(x + dx * r1, y + dy * r1)
    ctx.lineTo(x + dx * r2, y + dy * r2)
    ctx.stroke()
  }

  // Star: pops up fast, then shrinks away.
  const size = progress < 0.2 ? (progress / 0.2) * 7.5 : 7.5 * (1 - (progress - 0.2) / 0.8)
  if (size > 0.3) {
    ctx.globalAlpha = 1
    starPath(ctx, x, y, size, size * 0.45, 6, time * 3)
    ctx.fillStyle = COLORS.bumpFlash
    ctx.fill()
    ctx.lineWidth = 0.9
    ctx.strokeStyle = COLORS.outline
    ctx.stroke()
    starPath(ctx, x, y, size * 0.5, size * 0.25, 6, time * 3)
    ctx.fillStyle = COLORS.crashInner
    ctx.fill()
  }
  ctx.restore()
}

/** Screen-shake offset for the moment of impact; zero once it has settled. */
export function shakeOffset(time, maxAmplitude = EFFECTS.shakeAmplitude, duration = EFFECTS.shakeDuration) {
  if (time >= duration) return [0, 0]
  const amplitude = maxAmplitude * (1 - time / duration)
  return [amplitude * Math.sin(time * 90), amplitude * Math.cos(time * 71)]
}

/**
 * Wind streaks along the road that appear as speed builds. `intensity`
 * runs 0..1. Streaks sit at fixed road positions (hashed), so they scroll
 * with the road rather than flicker.
 */
export function drawSpeedStreaks(ctx, distance, intensity) {
  if (intensity <= 0) return
  const { streakCount, streakSpacing } = EFFECTS
  const length = 10 + 16 * intensity
  // Streaks move faster than the road so they read as wind.
  const travel = distance * 1.6
  const first = Math.floor(travel / streakSpacing)
  ctx.strokeStyle = COLORS.speedStreak
  ctx.lineCap = 'round'
  ctx.lineWidth = 0.7
  ctx.globalAlpha = 0.35 * intensity
  ctx.beginPath()
  for (let k = first; k > first - streakCount; k--) {
    const y = travel - k * streakSpacing
    if (y < -length || y > WORLD.height) continue
    // Mostly near the road edges, sometimes over the lanes.
    const edge = hash01(k * 13 + 5) < 0.5
    const x = edge
      ? ROAD.left + 4 + hash01(k * 13 + 6) * 8
      : ROAD.left + ROAD.width - 12 + hash01(k * 13 + 7) * 8
    ctx.moveTo(x, y)
    ctx.lineTo(x, y + length)
  }
  ctx.stroke()
  ctx.globalAlpha = 1
}

/** Exhaust puffs: soft grey circles that grow and fade. */
export function drawExhaust(ctx, puffs) {
  ctx.fillStyle = COLORS.exhaust
  for (const puff of puffs) {
    if (!puff.active) continue
    const t = puff.age / EFFECTS.exhaustLife
    ctx.globalAlpha = 0.6 * (1 - t)
    ctx.beginPath()
    ctx.arc(puff.x, puff.y, 0.8 + t * 2.4, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}
