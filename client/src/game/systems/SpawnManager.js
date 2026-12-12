import { DIFFICULTY, ENEMY, ROAD } from '../config/gameConfig.js'

const ALL_LANES = Array.from({ length: ROAD.laneCount }, (_, i) => i)

/**
 * Decides when and where enemy cars appear.
 *
 * Cars spawn in rows above the screen. All enemies scroll at the same
 * speed, so the distance between rows never changes once spawned and cars
 * can never overlap.
 *
 * Fairness rules:
 * - A row blocks at most laneCount - 1 lanes (a "wall" leaves one gap).
 * - At least one lane is free in both this row and the previous row, so a
 *   player can always get through two consecutive rows without changing
 *   lane.
 * - Rows are at least minRowGap apart (top to top), so the player always
 *   fits between two rows.
 */
export class SpawnManager {
  constructor({ config = ENEMY, gapJitter = DIFFICULTY.gapJitter, random = Math.random } = {}) {
    this.config = config
    this.gapJitter = gapJitter
    this.random = random
    this.prevBlocked = new Array(ROAD.laneCount).fill(false)
    this.rowBlocked = new Array(ROAD.laneCount).fill(false)
    this.colors = config.colors
    this.reset()
  }

  reset() {
    // Distance enemies have travelled since the last row spawned.
    this.travel = 0
    this.nextGap = this.config.firstRowGap
    this.prevBlocked.fill(false)
    this.lastColor = -1
  }

  /**
   * Keeps traffic from using colours that look like the player's racer.
   * At least two colours always remain, so neighbouring cars still differ.
   */
  setExcludedColors(excluded = []) {
    const allowed = this.config.colors.filter((color) => !excluded.includes(color))
    this.colors = allowed.length >= 2 ? allowed : this.config.colors
    this.lastColor = -1
  }

  /**
   * @param {number} dt simulation step
   * @param {number} screenSpeed enemy downward speed on screen
   * @param {{ gapTime: number, doubleChance: number }} difficulty
   * @param {(lane: number, y: number, color: string) => void} spawn
   * @param {number} [gapSpeed] speed used to space rows (default: screenSpeed).
   *   The engine passes the cruise speed, so rows keep their spacing on the
   *   road whether the player accelerates or brakes.
   */
  update(dt, screenSpeed, difficulty, spawn, gapSpeed = screenSpeed) {
    this.travel += screenSpeed * dt
    if (this.travel < this.nextGap) return

    this.travel -= this.nextGap
    // Start just above the screen, offset by any overshoot this step so
    // row spacing stays exact at any speed.
    const y = -this.config.height + this.travel
    this.chooseRow(difficulty.doubleChance)
    for (let lane = 0; lane < ROAD.laneCount; lane++) {
      if (this.rowBlocked[lane]) spawn(lane, y, this.nextColor())
    }
    for (let lane = 0; lane < ROAD.laneCount; lane++) this.prevBlocked[lane] = this.rowBlocked[lane]

    this.nextGap = this.gapFor(difficulty, gapSpeed)
  }

  gapFor(difficulty, screenSpeed) {
    const time = difficulty.gapTime * (1 + this.random() * this.gapJitter)
    return Math.max(this.config.minRowGap, time * screenSpeed)
  }

  /** Fills rowBlocked with a fair choice of lanes for the next row. */
  chooseRow(doubleChance) {
    const prevFree = ALL_LANES.filter((lane) => !this.prevBlocked[lane])
    this.rowBlocked.fill(false)

    if (this.random() < doubleChance) {
      // Two cars: the single free lane must also have been free last row.
      const freeLane = pick(prevFree, this.random)
      for (const lane of ALL_LANES) this.rowBlocked[lane] = lane !== freeLane
      return
    }

    // One car: it may not block the only lane that was free last row.
    const candidates = prevFree.length === 1 ? ALL_LANES.filter((lane) => lane !== prevFree[0]) : ALL_LANES
    this.rowBlocked[pick(candidates, this.random)] = true
  }

  nextColor() {
    const colors = this.colors
    // Avoid the same colour twice in a row so neighbouring cars stand out.
    let index = Math.floor(this.random() * colors.length)
    if (index === this.lastColor) index = (index + 1) % colors.length
    this.lastColor = index
    return colors[index]
  }
}

function pick(list, random) {
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))]
}
