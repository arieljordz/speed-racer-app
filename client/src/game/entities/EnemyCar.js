import { ENEMY, laneCenterX } from '../config/gameConfig.js'

/**
 * An enemy car. Instances are pooled and reused, so they are activated
 * with spawn() rather than constructed per car.
 */
export class EnemyCar {
  constructor(config = ENEMY) {
    this.config = config
    this.width = config.width
    this.height = config.height
    this.bounds = { x: 0, y: 0, width: 0, height: 0 }
    this.active = false
    this.lane = 0
    this.x = 0
    this.y = 0
    this.prevY = 0
    this.color = config.colors[0]
    this.model = 'sedan'
    this.passed = false
  }

  spawn(lane, y, color, model = 'sedan') {
    this.active = true
    this.lane = lane
    this.x = laneCenterX(lane)
    this.y = y
    this.prevY = y
    this.color = color
    this.model = model
    this.passed = false
  }

  /** @param {number} screenSpeed downward speed on screen, units/second */
  update(dt, screenSpeed) {
    this.prevY = this.y
    this.y += screenSpeed * dt
  }

  renderY(alpha) {
    return this.prevY + (this.y - this.prevY) * alpha
  }

  getBounds() {
    const { hitboxInsetX, hitboxInsetY } = this.config
    this.bounds.x = this.x - this.width / 2 + hitboxInsetX
    this.bounds.y = this.y + hitboxInsetY
    this.bounds.width = this.width - hitboxInsetX * 2
    this.bounds.height = this.height - hitboxInsetY * 2
    return this.bounds
  }
}
