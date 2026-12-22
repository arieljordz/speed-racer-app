import { expect, test } from '@playwright/test'

const stage = (page) => page.locator('[data-renderer]')
const play = (page) => page.getByRole('button', { name: 'Play', exact: true }).click()
const score = async (page) => Number(await page.getByTestId('hud-score').innerText())

test.describe('3D view', () => {
  test('draws Classic in 3D', async ({ page }) => {
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    // Shader and 3D errors only: the optional online API may be unreachable.
    page.on('console', (message) => {
      if (message.type() === 'error' && /three|webgl|shader|3D/i.test(message.text())) errors.push(message.text())
    })
    await page.goto('/')
    await expect(stage(page)).toHaveAttribute('data-renderer', '3d', { timeout: 20_000 })
    await play(page)
    await expect.poll(() => score(page), { timeout: 20_000 }).toBeGreaterThan(5)
    await expect(stage(page)).toHaveAttribute('data-renderer', '3d')
    expect(errors).toEqual([])
  })

  test('shows the Garage car in 3D, and fits every control on screen', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Garage' }).click()
    await expect(page.locator('[data-garage]')).toHaveAttribute('data-garage', '3d', { timeout: 20_000 })
    const game = await stage(page).boundingBox()
    for (const name of ['Previous racer', 'Next racer', 'Back']) {
      const box = await page.getByRole('button', { name }).boundingBox()
      expect(box.x).toBeGreaterThanOrEqual(game.x)
      expect(box.x + box.width).toBeLessThanOrEqual(game.x + game.width)
    }
    // Opening it again and again must not cost the game its own 3D view.
    for (let i = 0; i < 3; i++) {
      await page.getByRole('button', { name: 'Back' }).click()
      await page.getByRole('button', { name: 'Garage' }).click()
      await expect(page.locator('[data-garage]')).toHaveAttribute('data-garage', '3d', { timeout: 20_000 })
    }
    await expect(stage(page)).toHaveAttribute('data-renderer', '3d')
  })

  test('a key or tap skips the rest of a crash without pressing anything', async ({ page, isMobile }) => {
    // A stopped clock: the game only moves when told to.
    await page.clock.install()
    await page.goto('/')
    await expect(stage(page)).toHaveAttribute('data-renderer', '3d', { timeout: 20_000 })
    await play(page)
    const pause = page.getByRole('button', { name: 'Pause game' })
    const gameOver = page.getByRole('heading', { name: 'Game over' })
    await expect(pause).toBeVisible()
    await page.clock.pauseAt(Date.now() + 60_000)
    // Nobody steers, so the car soon hits something.
    for (let i = 0; i < 400 && (await pause.isVisible()); i++) await page.clock.runFor(100)
    await page.clock.runFor(450)
    await expect(gameOver).toBeHidden()

    const { x, y, width, height } = await stage(page).boundingBox()
    if (isMobile) await page.touchscreen.tap(x + width / 2, y + height * 0.6)
    else await page.keyboard.press('Enter')
    await expect(gameOver).toBeVisible()
    await page.clock.runFor(500)
    await expect(gameOver).toBeVisible()
  })

  test('falls back to 2D when WebGL is not available', async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        return type.startsWith('webgl') ? null : original.call(this, type, ...rest)
      }
    })
    await page.goto('/')
    await expect(stage(page)).toHaveAttribute('data-renderer', '2d', { timeout: 20_000 })
    await page.getByRole('button', { name: 'Garage' }).click()
    await expect(page.locator('[data-garage="2d"] canvas')).toBeVisible()
    await page.getByRole('button', { name: 'Back' }).click()
    await play(page)
    await expect.poll(() => score(page), { timeout: 20_000 }).toBeGreaterThan(5)
    // The 2D canvas now carries the whole game: its centre is painted.
    const alpha = await page
      .getByRole('img', { name: 'Speed Racer game area' })
      .evaluate((c) => c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data[3])
    expect(alpha).toBe(255)
  })

  test('pauses and carries on in 2D if the graphics context is lost, then returns to 3D', async ({ page, isMobile }) => {
    test.skip(isMobile, 'does not depend on the device; runs once, on desktop')
    await page.goto('/')
    await expect(stage(page)).toHaveAttribute('data-renderer', '3d', { timeout: 20_000 })
    await play(page)
    await expect(page.getByRole('button', { name: 'Pause game' })).toBeVisible()
    await page.evaluate(() => {
      const canvas = document.querySelector('canvas[aria-hidden]')
      window.loseContext = canvas.getContext('webgl2').getExtension('WEBGL_lose_context')
      window.loseContext.loseContext()
    })
    await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible()
    await expect(stage(page)).toHaveAttribute('data-renderer', '2d')
    await page.evaluate(() => window.loseContext.restoreContext())
    await expect(stage(page)).toHaveAttribute('data-renderer', '3d')
    // Coming back never resumes the run by itself.
    await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible()
  })

  test('starts the run once 3D has loaded if Play is pressed early', async ({ page }) => {
    let release
    const held = new Promise((resolve) => (release = resolve))
    await page.route(/SceneView.*\.js/, async (route) => {
      await held
      await route.continue()
    })
    await page.goto('/')
    await play(page)
    await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toBeVisible()
    release()
    await expect(page.getByRole('button', { name: 'Pause game' })).toBeVisible({ timeout: 20_000 })
    await expect(stage(page)).toHaveAttribute('data-renderer', '3d')
  })
})
