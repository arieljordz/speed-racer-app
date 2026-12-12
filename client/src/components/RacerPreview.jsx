import { useLayoutEffect, useRef } from 'react'
import { COLORS } from '../game/config/gameConfig.js'
import { CAR_BOX, drawRacer } from '../game/render/sprites.js'

// Preview scene in world units: the racer on a short strip of road.
const SCENE_WIDTH = CAR_BOX.width + 20
const SCENE_HEIGHT = CAR_BOX.height + 8

/**
 * Draws a racer on a strip of road (Garage and main menu). Drawn once per
 * racer, not animated. `scale` is CSS pixels per world unit.
 */
export function RacerPreview({ racer, scale = 2, className }) {
  const canvasRef = useRef(null)
  const cssWidth = SCENE_WIDTH * scale
  const cssHeight = SCENE_HEIGHT * scale

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const dpr = window.devicePixelRatio || 1
    canvas.width = cssWidth * dpr
    canvas.height = cssHeight * dpr
    const ctx = canvas.getContext('2d')
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'

    ctx.fillStyle = COLORS.road
    ctx.fillRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT)
    // Rounded lane dashes either side of the car.
    ctx.fillStyle = COLORS.laneDash
    for (let y = -4; y < SCENE_HEIGHT; y += 12) {
      ctx.beginPath()
      ctx.roundRect(2, y, 2, 8, 1)
      ctx.roundRect(SCENE_WIDTH - 4, y, 2, 8, 1)
      ctx.fill()
    }
    drawRacer(ctx, racer, SCENE_WIDTH / 2, 4, CAR_BOX.width, CAR_BOX.height)
  }, [racer, scale, cssWidth, cssHeight])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`block rounded-xl ${className ?? ''}`}
      style={{ width: cssWidth, height: cssHeight }}
    />
  )
}
