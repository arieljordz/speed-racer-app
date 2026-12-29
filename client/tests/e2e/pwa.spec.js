import { expect, test } from '@playwright/test'

// Service worker behaviour does not depend on the device, so these run on
// the desktop profile only.
test.beforeEach(({ isMobile }) => {
  test.skip(isMobile, 'PWA checks run once, on desktop')
})

/** Waits until the service worker is installed and controlling the page. */
async function waitForServiceWorkerControl(page) {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  // The first load is not controlled; a reload is served by the worker.
  await page.reload()
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
}

test('serves a valid web app manifest with installable icons', async ({ page, request }) => {
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(href).toBeTruthy()

  const response = await request.get(href)
  expect(response.ok()).toBe(true)
  const manifest = await response.json()
  expect(manifest).toMatchObject({
    name: 'Speed Racer',
    short_name: 'Speed Racer',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    theme_color: '#0b0d17',
    background_color: '#0b0d17',
  })

  const sizes = manifest.icons.map((icon) => `${icon.sizes}:${icon.purpose}`)
  expect(sizes).toEqual(expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']))

  for (const icon of manifest.icons) {
    const iconResponse = await request.get(`/${icon.src}`)
    expect(iconResponse.ok(), icon.src).toBe(true)
    expect(iconResponse.headers()['content-type']).toContain('image/png')
  }
})

test('registers a service worker that controls the page', async ({ page }) => {
  await waitForServiceWorkerControl(page)
})

test('tells the player when the game is ready to play offline', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Ready to play offline.')).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'OK' }).click()
  await expect(page.getByText('Ready to play offline.')).toBeHidden()
})

test('launches and plays offline after the first visit', async ({ page, context }) => {
  await waitForServiceWorkerControl(page)

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: /speed\s*racer/i })).toBeVisible()

  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pause game' })).toBeVisible()
  await expect
    .poll(async () => Number(await page.getByTestId('hud-score').innerText()), { timeout: 10_000 })
    .toBeGreaterThan(5)

  await context.setOffline(false)
})

test('answers pages from the cache, but never API or file addresses', async ({ page }) => {
  await waitForServiceWorkerControl(page)
  for (const [url, cached] of [
    ['/some/page', true],
    ['/api/health', false],
    ['/missing.png', false],
  ]) {
    const response = await page.goto(url)
    expect(response.fromServiceWorker(), url).toBe(cached)
  }
})

test('hides notices while a menu panel is open', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Ready to play offline.')).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'How to play' }).click()
  await expect(page.getByText('Ready to play offline.')).toBeHidden()
  // The panel's Back button must be clickable.
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByText('Ready to play offline.')).toBeVisible()
})

test('does not show notices during a run', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Ready to play offline.')).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByText('Ready to play offline.')).toBeHidden()
})
