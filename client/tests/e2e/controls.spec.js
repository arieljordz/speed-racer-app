import { expect, test } from '@playwright/test'
import { PLAYER, ROAD, WORLD } from '../../src/game/config/gameConfig.js'
import { DEFAULT_RACER_ID, RACERS } from '../../src/game/config/racers.js'

const play = (page) => page.getByRole('button', { name: 'Play', exact: true }).click()
const paused = (page) => page.getByRole('heading', { name: 'Paused' })
const bodyColor = RACERS.find((racer) => racer.id === DEFAULT_RACER_ID).colors.body

/** Forces the flat 2D view, where the car can be found by its color. */
const disableWebGL = (page) =>
  page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type.startsWith('webgl') ? null : original.call(this, type, ...rest)
    }
  })

/** The lane (0 to 3) the player's car is drawn in, or -1 if not found. */
const playerLane = (page) =>
  page.getByRole('img', { name: 'Speed Racer game area' }).evaluate(
    (canvas, { world, road, player, color }) => {
      const scale = canvas.width / world.width
      const top = Math.round((world.height - player.bottomMargin - player.height) * scale)
      const { data, width } = canvas
        .getContext('2d')
        .getImageData(0, top, canvas.width, Math.round(player.height * scale))
      const target = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
      let sum = 0
      let count = 0
      for (let i = 0; i < data.length; i += 4) {
        if (target.every((value, c) => Math.abs(data[i + c] - value) < 12)) {
          sum += (i / 4) % width
          count++
        }
      }
      return count ? Math.floor((sum / count / scale - road.left) / road.laneWidth) : -1
    },
    { world: WORLD, road: ROAD, player: PLAYER, color: bodyColor },
  )

test.describe('lane changes', () => {
  test('a tap moves one lane, holding repeats, and the outer lanes stop the car', async ({ page, isMobile }) => {
    await disableWebGL(page)
    // A stopped clock: the game only moves when told to, so the hold timing
    // is exact and the whole test ends before traffic reaches the car.
    await page.clock.install()
    await page.goto('/')
    await expect(page.locator('[data-renderer]')).toHaveAttribute('data-renderer', '2d', { timeout: 20_000 })
    await page.clock.pauseAt(Date.now() + 60_000)
    await play(page)
    await expect(page.getByRole('button', { name: 'Pause game' })).toBeVisible()

    const keys = { left: 'ArrowLeft', right: 'KeyD' }
    const press = async (direction) => {
      if (!isMobile) return page.keyboard.down(keys[direction])
      const box = await page.getByRole('button', { name: `Move ${direction}` }).boundingBox()
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.mouse.down()
    }
    const release = (direction) => (isMobile ? page.mouse.up() : page.keyboard.up(keys[direction]))
    const tap = async (direction) => {
      await press(direction)
      await release(direction)
      await page.clock.runFor(200)
    }

    await page.clock.runFor(50)
    expect(await playerLane(page)).toBe(PLAYER.startLane)
    await tap('left')
    expect(await playerLane(page)).toBe(0)
    await tap('left')
    expect(await playerLane(page)).toBe(0)

    // Held: moves at once, again after 250 ms, then every 150 ms.
    await press('right')
    await page.clock.runFor(180)
    expect(await playerLane(page)).toBe(1)
    await page.clock.runFor(190)
    expect(await playerLane(page)).toBe(2)
    await page.clock.runFor(180)
    expect(await playerLane(page)).toBe(3)
    await page.clock.runFor(300)
    expect(await playerLane(page)).toBe(3)
    await release('right')

    // Letting go stops the repeats.
    await tap('left')
    await page.clock.runFor(300)
    expect(await playerLane(page)).toBe(2)
  })
})

test.describe('auto-pause', () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile, 'does not depend on the device; runs once, on desktop')
  })

  test('pauses when the page is hidden and never resumes by itself', async ({ page }) => {
    await page.goto('/')
    await play(page)
    await expect(page.getByRole('button', { name: 'Pause game' })).toBeVisible()
    const setHidden = (hidden) =>
      page.evaluate((value) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => value })
        document.dispatchEvent(new Event('visibilitychange'))
      }, hidden)

    await setHidden(true)
    await expect(paused(page)).toBeVisible()
    await setHidden(false)
    await page.waitForTimeout(300)
    await expect(paused(page)).toBeVisible()
    await page.getByRole('button', { name: 'Resume' }).click()
    await expect(paused(page)).toBeHidden()
  })

  test('pauses when the window loses focus, and lets go of a held key', async ({ page }) => {
    await page.goto('/')
    await play(page)
    const bonus = page.getByText(/^x\d\.\d$/)
    await expect(bonus).toHaveText('x1.0')
    await page.keyboard.down('ArrowUp')
    await expect(bonus).toHaveText('x2.0')

    // The key is never released: a real browser would not report it either.
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await expect(paused(page)).toBeVisible()
    await page.getByRole('button', { name: 'Resume' }).click()
    await expect(bonus).toHaveText('x1.0')
  })
})
