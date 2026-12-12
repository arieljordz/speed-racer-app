import { PLAYER, ROAD, WORLD, laneCenterX } from '../config/gameConfig.js'

// Smooth start and stop for the lane slide.
function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)
}

/**
 * The player's car. It always sits in one of the lanes or slides between
 * them; x is the centre of the car in world units.
 */
export class PlayerCar {
  constructor(config = PLAYER) {
    this.config = config
    this.width = config.width
    this.height = config.height
    this.y = WORLD.height - config.bottomMargin - config.height
    this.bounds = { x: 0, y: 0, width: 0, height: 0 }
    this.reset()
  }

  reset() {
    this.lane = this.config.startLane
    this.x = laneCenterX(this.lane)
    this.prevX = this.x
    this.slideFromX = this.x
    this.slideTime = 0
    this.sliding = false
  }

  /** Request a move of one lane (-1 left, +1 right). Ignored at the edges. */
  moveBy(delta) {
    const target = Math.min(ROAD.laneCount - 1, Math.max(0, this.lane + delta))
    if (target === this.lane) return false
    this.lane = target
    // Start from the current position so a second move mid-slide is smooth.
    this.slideFromX = this.x
    this.slideTime = 0
    this.sliding = true
    return true
  }

  update(dt) {
    this.prevX = this.x
    if (!this.sliding) return
    this.slideTime += dt
    const t = Math.min(1, this.slideTime / this.config.laneChangeDuration)
    const targetX = laneCenterX(this.lane)
    this.x = this.slideFromX + (targetX - this.slideFromX) * easeInOut(t)
    if (t >= 1) {
      this.x = targetX
      this.sliding = false
    }
  }

  /**
   * How far the car leans into a lane change, for drawing only: -1 (full
   * left) .. 1 (full right), strongest halfway through the slide.
   */
  leanAmount() {
    if (!this.sliding) return 0
    const t = Math.min(1, this.slideTime / this.config.laneChangeDuration)
    const direction = Math.sign(laneCenterX(this.lane) - this.slideFromX)
    return direction * Math.sin(Math.PI * t)
  }

  /** X position to draw at, interpolated between simulation steps. */
  renderX(alpha) {
    return this.prevX + (this.x - this.prevX) * alpha
  }

  /** Collision box in world units (top-left origin). Reuses one object. */
  getBounds() {
    const { hitboxInsetX, hitboxInsetY } = this.config
    this.bounds.x = this.x - this.width / 2 + hitboxInsetX
    this.bounds.y = this.y + hitboxInsetY
    this.bounds.width = this.width - hitboxInsetX * 2
    this.bounds.height = this.height - hitboxInsetY * 2
    return this.bounds
  }
}
