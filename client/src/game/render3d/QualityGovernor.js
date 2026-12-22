import { RENDER3D } from '../config/gameConfig.js'

/**
 * Lowers the 3D picture's sharpness when the device cannot keep up. Feed it
 * the time between frames; `scale` is the share of full resolution to use.
 *
 * It only steps down (going back up mid-run would make the picture flicker
 * between sizes). If a step brings no real improvement the limit is
 * elsewhere, such as a phone in battery saver capped at 30 fps, so it
 * undoes the step and stops.
 */
export class QualityGovernor {
  constructor(config = RENDER3D.quality) {
    this.config = config
    this.level = 0
    this.settled = false
    this.before = 0
    this.resetWindow()
  }

  get scale() {
    return this.config.levels[this.level]
  }

  resetWindow() {
    this.frames = 0
    this.total = 0
  }

  /** @returns {boolean} true when `scale` has just changed */
  sample(ms) {
    const { windowFrames, slowFrameMs, maxFrameMs, minGain, levels } = this.config
    // Long gaps are pauses or a hidden tab, not slow drawing.
    if (this.settled || !(ms > 0) || ms > maxFrameMs) return false
    this.frames++
    this.total += ms
    if (this.frames < windowFrames) return false
    const average = this.total / this.frames
    this.resetWindow()

    if (this.before && average > this.before * (1 - minGain)) {
      this.level--
      this.settled = true
      return true
    }
    this.before = 0
    if (average <= slowFrameMs || this.level === levels.length - 1) return false
    this.before = average
    this.level++
    return true
  }
}
