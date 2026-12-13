import { expect, test } from '@playwright/test'

const hudScore = async (page) => Number(await page.getByTestId('hud-score').innerText())

test.describe('gameplay', () => {
  test('starts a run from the main menu and scores points', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /speed\s*racer/i })).toBeVisible()
    await page.getByRole('button', { name: 'Play', exact: true }).click()

    await expect(page.getByRole('button', { name: 'Pause game' })).toBeVisible()
    await expect.poll(() => hudScore(page), { timeout: 10_000 }).toBeGreaterThan(5)
  })

  test('pauses with the pause button and resumes', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await page.getByRole('button', { name: 'Pause game' }).click()
    await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible()

    // The score must not change while paused.
    const scoreWhilePaused = await hudScore(page)
    await page.waitForTimeout(500)
    expect(await hudScore(page)).toBe(scoreWhilePaused)

    await page.getByRole('button', { name: 'Resume' }).click()
    await expect(page.getByRole('heading', { name: 'Paused' })).toBeHidden()
  })

  test('mutes music from the pause screen without leaving the run', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await page.getByRole('button', { name: 'Pause game' }).click()
    const music = page.getByRole('switch', { name: 'Music' })
    await expect(music).toHaveAttribute('aria-checked', 'true')
    await music.click()
    await expect(music).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible()

    // The same setting, as the Settings screen shows it.
    await page.getByRole('button', { name: 'Settings' }).click()
    await expect(page.getByRole('switch', { name: 'Music' })).toHaveAttribute('aria-checked', 'false')
  })

  test('restarts a run from the pause screen', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await expect.poll(() => hudScore(page), { timeout: 10_000 }).toBeGreaterThan(20)
    await page.getByRole('button', { name: 'Pause game' }).click()
    await page.getByRole('button', { name: 'Restart' }).click()
    await expect(page.getByRole('heading', { name: 'Paused' })).toBeHidden()
    expect(await hudScore(page)).toBeLessThan(20)
  })

  test('pauses and resumes with the keyboard', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard controls are a desktop feature')
    await page.goto('/')
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { name: 'Paused' })).toBeHidden()
  })

  test('ends the run on a crash and records it in the high scores', async ({ page }) => {
    // An idle car meets traffic at random; with four lanes that can take a while.
    test.setTimeout(150_000)
    await page.goto('/')
    await page.getByRole('button', { name: 'Play', exact: true }).click()

    // Without steering, traffic in the starting lane soon hits the player.
    await expect(page.getByRole('heading', { name: 'Game Over' })).toBeVisible({ timeout: 120_000 })
    await expect(page.getByText('New best!')).toBeVisible()

    await page.getByRole('button', { name: 'Main menu' }).click()
    await page.getByRole('button', { name: 'High scores' }).click()
    await expect(page.getByRole('table')).toBeVisible()
    await expect(page.getByRole('row')).toHaveCount(2) // header + one run
  })

  test('restarts after game over', async ({ page }) => {
    test.setTimeout(150_000)
    await page.goto('/')
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Game Over' })).toBeVisible({ timeout: 120_000 })
    await page.getByRole('button', { name: 'Play again' }).click()
    await expect(page.getByRole('button', { name: 'Pause game' })).toBeVisible()
  })
})

test.describe('menus and settings', () => {
  test('opens How to Play and returns with Back', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'How to play' }).click()
    await expect(page.getByRole('heading', { name: 'How to play' })).toBeVisible()
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  })

  test('keeps settings after a reload', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Settings' }).click()
    const music = page.getByRole('switch', { name: 'Music' })
    await expect(music).toHaveAttribute('aria-checked', 'true')
    await music.click()
    await expect(music).toHaveAttribute('aria-checked', 'false')

    await page.reload()
    await page.getByRole('button', { name: 'Settings' }).click()
    await expect(page.getByRole('switch', { name: 'Music' })).toHaveAttribute('aria-checked', 'false')
  })
})

test.describe('controls by device', () => {
  test('shows touch controls only on touch devices', async ({ page, isMobile }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    const left = page.getByRole('button', { name: 'Move left' })
    if (isMobile) await expect(left).toBeVisible()
    else await expect(left).toHaveCount(0)
  })

  test('accelerates and brakes, showing the score bonus', async ({ page, isMobile }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    const bonus = page.getByText(/^x\d\.\d$/)
    await expect(bonus).toHaveText('x1.0')
    if (isMobile) {
      const gas = page.getByRole('button', { name: 'Accelerate' })
      const box = await gas.boundingBox()
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.mouse.down()
      await expect(bonus).toHaveText('x2.0')
      await page.mouse.up()
    } else {
      await page.keyboard.down('ArrowUp')
      await expect(bonus).toHaveText('x2.0')
      await page.keyboard.up('ArrowUp')
      await page.keyboard.down('KeyS')
      await expect(bonus).toHaveText('x0.5')
      await page.keyboard.up('KeyS')
    }
    await expect(bonus).toHaveText('x1.0')
  })

  test('shows touch controls only during a run', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch controls only appear on touch devices')
    await page.goto('/')
    const controls = ['Move left', 'Move right', 'Brake', 'Accelerate']
    for (const name of controls) await expect(page.getByRole('button', { name })).toHaveCount(0)

    await page.getByRole('button', { name: 'Play', exact: true }).click()
    for (const name of controls) await expect(page.getByRole('button', { name })).toBeVisible()

    // Still there while paused, gone in the Settings panel.
    await page.getByRole('button', { name: 'Pause game' }).click()
    await expect(page.getByRole('button', { name: 'Move left' })).toBeVisible()
    await page.getByRole('button', { name: 'Settings' }).click()
    await expect(page.getByRole('button', { name: 'Move left' })).toHaveCount(0)
    await expect(page.getByRole('switch', { name: 'Speed controls' })).toHaveCount(0)
  })

  test('does not scroll the page', async ({ page }) => {
    await page.goto('/')
    const scrollable = await page.evaluate(
      () => document.documentElement.scrollHeight > window.innerHeight + 1 || document.documentElement.scrollWidth > window.innerWidth + 1,
    )
    expect(scrollable).toBe(false)
  })
})

test.describe('garage', () => {
  test('picks a racer, shows it on the menu and keeps it after a reload', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Nova #7')).toBeVisible()
    await page.getByRole('button', { name: 'Garage' }).click()
    await expect(page.getByRole('heading', { name: 'Garage' })).toBeVisible()

    // Touch-sized arrow buttons browse the racers.
    const next = page.getByRole('button', { name: 'Next racer' })
    const box = await next.boundingBox()
    expect(box.width).toBeGreaterThanOrEqual(48)
    expect(box.height).toBeGreaterThanOrEqual(48)
    await next.click()
    await next.click()
    await page.getByRole('button', { name: 'Select Vega' }).click()

    await expect(page.getByText('Vega #12')).toBeVisible()
    await page.reload()
    await expect(page.getByText('Vega #12')).toBeVisible()

    // The chosen racer plays like any other.
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Pause game' })).toBeVisible()
  })

  test('browses with the keyboard and Back keeps the old racer', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard controls are a desktop feature')
    await page.goto('/')
    await page.getByRole('button', { name: 'Garage' }).click()
    await page.keyboard.press('ArrowLeft')
    await expect(page.getByText('Ironsides')).toBeVisible()
    await page.keyboard.press('d')
    await expect(page.getByRole('button', { name: 'Keep Nova' })).toBeVisible()
    await page.keyboard.press('a')
    await page.keyboard.press('Escape')
    await expect(page.getByText('Nova #7')).toBeVisible()
  })
})
