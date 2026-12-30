import { expect, test } from '@playwright/test'
import { STORAGE_KEY } from '../../src/services/localProgress.js'

const play = (page) => page.getByRole('button', { name: 'Play', exact: true }).click()
const score = async (page) => Number(await page.getByTestId('hud-score').innerText())

const store = (page, value) =>
  page.addInitScript(([key, text]) => localStorage.setItem(key, text), [STORAGE_KEY, value])

const expectPlayable = async (page) => {
  await play(page)
  await expect.poll(() => score(page), { timeout: 20_000 }).toBeGreaterThan(0)
}

test.describe('saved progress', () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile, 'does not depend on the device; runs once, on desktop')
  })

  test('shows the saved best score on the menu and during a run', async ({ page }) => {
    await store(page, JSON.stringify({ bestScore: 4321 }))
    await page.goto('/')
    await expect(page.getByText('Best 4321')).toBeVisible()
    await play(page)
    await expect(page.getByRole('group', { name: 'Score' })).toContainText('4321')
  })

  const badData = {
    unreadable: '{not json',
    invalid: JSON.stringify({ bestScore: -5, topScores: 'none', settings: { music: 'loud' }, racerId: 'nobody' }),
  }
  for (const [name, value] of Object.entries(badData)) {
    test(`starts with defaults when saved data is ${name}`, async ({ page }) => {
      await store(page, value)
      await page.goto('/')
      await expect(page.getByText('Nova #7')).toBeVisible()
      await expect(page.getByText(/^Best/)).toHaveCount(0)
      await page.getByRole('button', { name: 'Settings' }).click()
      await expect(page.getByRole('switch', { name: 'Music' })).toHaveAttribute('aria-checked', 'true')
      await page.getByRole('button', { name: 'Back' }).click()
      await expectPlayable(page)
    })
  }

  test('plays when the browser blocks storage', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError')
        },
      })
    })
    await page.goto('/')
    await expectPlayable(page)
  })
})
