import { WORLD } from '../config/gameConfig.js'

// Integer scaling keeps pixel art crisp, but rounding down can waste a lot
// of screen at small scales (e.g. 1.9x -> 1x). Accept the integer scale
// only if it keeps at least this share of the available size.
const MIN_INTEGER_FILL = 0.85

/**
 * Works out how to size the canvas for a container.
 *
 * @param {number} containerWidth  CSS pixels available
 * @param {number} containerHeight CSS pixels available
 * @param {number} dpr             window.devicePixelRatio
 * @returns {{ pixelScale: number, canvasWidth: number, canvasHeight: number, cssWidth: number, cssHeight: number } | null}
 *   pixelScale is device pixels per world unit; canvas* are backing-store
 *   pixels; css* are the on-screen size. Null if there is no space.
 */
export function computeCanvasScale(containerWidth, containerHeight, dpr = 1) {
  const fit = Math.min(containerWidth / WORLD.width, containerHeight / WORLD.height)
  if (!(fit > 0) || !(dpr > 0)) return null

  const devicePixels = fit * dpr
  const integerScale = Math.floor(devicePixels)
  const pixelScale = integerScale >= 1 && integerScale / devicePixels >= MIN_INTEGER_FILL ? integerScale : devicePixels

  const canvasWidth = Math.max(1, Math.round(WORLD.width * pixelScale))
  const canvasHeight = Math.max(1, Math.round(WORLD.height * pixelScale))
  return {
    pixelScale,
    canvasWidth,
    canvasHeight,
    cssWidth: canvasWidth / dpr,
    cssHeight: canvasHeight / dpr,
  }
}
