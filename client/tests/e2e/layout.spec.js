import { expect, test } from '@playwright/test'

// Runs on every device project: desktop, phones (portrait and landscape)
// and tablet.

const box = (locator) => locator.boundingBox()

const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

test.describe('responsive layout', () => {
  test('keeps the game area 9:16, fully on screen', async ({ page }) => {
    await page.goto('/')
    const canvas = page.getByRole('img', { name: 'Speed Racer game area' })
    await expect(canvas).toBeVisible()
    const rect = await box(canvas)
    const viewport = page.viewportSize()

    expect(rect.width / rect.height).toBeCloseTo(9 / 16, 1)
    expect(rect.x).toBeGreaterThanOrEqual(0)
    expect(rect.y).toBeGreaterThanOrEqual(0)
    expect(rect.x + rect.width).toBeLessThanOrEqual(viewport.width + 0.5)
    expect(rect.y + rect.height).toBeLessThanOrEqual(viewport.height + 0.5)
    // Uses a good share of the screen rather than a postage stamp.
    expect(Math.max(rect.width / viewport.width, rect.height / viewport.height)).toBeGreaterThan(0.6)
  })

  test('renders a crisp canvas for the device pixel ratio', async ({ page }) => {
    await page.goto('/')
    const { backing, css, dpr } = await page.getByRole('img', { name: 'Speed Racer game area' }).evaluate((c) => ({
      backing: c.width,
      css: c.getBoundingClientRect().width,
      dpr: window.devicePixelRatio,
    }))
    // The backing store matches the on-screen size in device pixels.
    expect(Math.abs(backing - css * dpr)).toBeLessThanOrEqual(2)
  })

  test('touch controls are large and do not cover the game', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch controls only appear on touch devices')
    await page.goto('/')
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    const game = await box(page.getByRole('img', { name: 'Speed Racer game area' }))
    const viewport = page.viewportSize()
    const controls = []
    for (const name of ['Move left', 'Move right', 'Brake', 'Accelerate']) {
      const control = await box(page.getByRole('button', { name }))
      expect(control.width).toBeGreaterThanOrEqual(48)
      expect(control.height).toBeGreaterThanOrEqual(48)
      expect(overlaps(control, game)).toBe(false)
      expect(control.x + control.width).toBeLessThanOrEqual(viewport.width + 1)
      expect(control.y + control.height).toBeLessThanOrEqual(viewport.height + 1)
      for (const other of controls) expect(overlaps(control, other)).toBe(false)
      controls.push(control)
    }
    // Steering on the left, pedals on the right.
    const [left, right, brake, gas] = controls
    expect(right.x).toBeGreaterThan(left.x)
    expect(Math.min(brake.x, gas.x)).toBeGreaterThan(right.x)
  })

  test('in portrait, the controls take space only during a run', async ({ page, isMobile }) => {
    const viewport = page.viewportSize()
    test.skip(!isMobile || viewport.width > viewport.height, 'portrait touch layout only')
    await page.goto('/')
    const canvas = page.getByRole('img', { name: 'Speed Racer game area' })
    await expect(canvas).toBeVisible()

    // Menu: no band reserved at the bottom; the game is centered in the
    // full height.
    const menu = await box(canvas)
    const below = viewport.height - (menu.y + menu.height)
    expect(Math.abs(below - menu.y)).toBeLessThan(4)

    // Run: the controls' row appears below the game, never over it.
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    const left = await box(page.getByRole('button', { name: 'Move left' }))
    const run = await box(canvas)
    expect(left.y).toBeGreaterThanOrEqual(run.y + run.height)
    expect(run.y).toBeLessThan(menu.y + 1)
  })

  test('menu buttons meet the 48 px touch target and fit on screen', async ({ page }) => {
    await page.goto('/')
    const viewport = page.viewportSize()
    const buttons = page.getByRole('navigation', { name: 'Main menu' }).getByRole('button')
    const count = await buttons.count()
    expect(count).toBeGreaterThan(0)
    for (let i = 0; i < count; i++) {
      const rect = await box(buttons.nth(i))
      // 48 CSS px (min-h-12); at fractional positions the measured box can
      // come out a few hundred-thousandths of a pixel short.
      expect(rect.height).toBeGreaterThanOrEqual(47.99)
      expect(rect.y + rect.height).toBeLessThanOrEqual(viewport.height)
    }
  })
})
