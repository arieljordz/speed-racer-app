import { expect, test } from '@playwright/test'

// Runs on every device project. The small-phone and tablet profiles say they
// are an iPhone and an iPad, so they get the Share menu steps instead.

const installButton = (page) => page.getByRole('button', { name: 'Install', exact: true })
const isIos = (page) => page.evaluate(() => /iPhone|iPad/.test(navigator.userAgent))

/** Stands in for the browser's own event, which test browsers do not send. */
const offerInstall = (page) =>
  page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true })
    event.prompt = async () => {
      window.installPrompts = (window.installPrompts ?? 0) + 1
    }
    window.dispatchEvent(event)
  })

test('the Install button opens the browser dialog and fits the menu', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  test.skip(await isIos(page), 'iPhone and iPad have no install dialog')
  await expect(installButton(page)).toBeHidden()

  await offerInstall(page)
  await expect(installButton(page)).toBeVisible()
  const viewport = page.viewportSize()
  const buttons = page.getByRole('navigation', { name: 'Main menu' }).getByRole('button')
  for (const button of await buttons.all()) {
    const rect = await button.boundingBox()
    expect(rect.height).toBeGreaterThanOrEqual(47.99)
    expect(rect.y + rect.height).toBeLessThanOrEqual(viewport.height)
    // No label is cut off or spills out of its button.
    expect(await button.evaluate((b) => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(0)
  }
  expect((await installButton(page).boundingBox()).width).toBeGreaterThanOrEqual(48)

  await installButton(page).click()
  expect(await page.evaluate(() => window.installPrompts)).toBe(1)
  await expect(installButton(page)).toBeHidden()
})

test('on iPhone and iPad, Install explains the Share menu', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  test.skip(!(await isIos(page)), 'other browsers open their own dialog')

  await installButton(page).click()
  await expect(page.getByRole('heading', { name: 'Install' })).toBeVisible()
  await expect(page.getByText('Add to Home Screen', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(installButton(page)).toBeVisible()
})
