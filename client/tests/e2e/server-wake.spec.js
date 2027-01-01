import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { build, preview } from 'vite'

// These tests need a build with online features, and a server that serves
// both the game and the API and can be stopped, like the one on Render. The
// other tests use the offline-only build.
const PORT = 4174
const URL = `http://localhost:${PORT}`

const WAKING = 'The server is waking up. After a quiet time this can take a minute.'
const RETRYING = 'Cannot reach the server. Trying again…'
const OFFLINE = 'You are offline. The app continues when you are connected.'

const SESSION = JSON.stringify({ token: 'tok', user: { id: 'u1', username: 'Ace' } })
const PROFILE = { player: { bestScore: 777, totalGames: 3, totalDistance: 900, selectedCar: 'nova' }, rank: 5 }

let outDir
let server
// How the API answers: wait this long, then with this status.
let api

const apiPlugin = {
  name: 'test-api',
  configurePreviewServer({ middlewares }) {
    middlewares.use('/api', (req, res) => {
      const { delay, status } = api
      setTimeout(() => {
        res.writeHead(status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(status !== 200 ? { error: 'error', message: 'No' } : req.url === '/players/me' ? PROFILE : {}))
      }, delay)
    })
  },
}

const startServer = async () => {
  server = await preview({ build: { outDir }, plugins: [apiPlugin], preview: { port: PORT, strictPort: true }, logLevel: 'error' })
}
const stopServer = async () => {
  await server?.close()
  server = null
}

const signIn = (page) => page.addInitScript((session) => localStorage.setItem('retro-racing:session:v1', session), SESSION)
const message = (page, text) => page.getByRole('status').filter({ hasText: text })
const playButton = (page) => page.getByRole('button', { name: 'Play', exact: true })

async function expectProfile(page) {
  await page.getByRole('button', { name: 'Account' }).click()
  await expect(page.getByText('777')).toBeVisible()
}

async function visitAndCache(page) {
  await page.goto(URL)
  await page.evaluate(() => navigator.serviceWorker.ready)
}

test.beforeAll(async () => {
  test.setTimeout(120_000)
  outDir = await mkdtemp(path.join(tmpdir(), 'speed-racer-online-'))
  const before = process.env.VITE_API_URL
  process.env.VITE_API_URL = '/'
  try {
    await build({ build: { outDir, emptyOutDir: true }, logLevel: 'error' })
  } finally {
    if (before === undefined) delete process.env.VITE_API_URL
    else process.env.VITE_API_URL = before
  }
})

test.afterAll(async () => {
  if (outDir) await rm(outDir, { recursive: true, force: true })
})

test.beforeEach(async () => {
  api = { delay: 0, status: 200 }
  await startServer()
})

test.afterEach(stopServer)

test('the message fits on screen without covering the game', async ({ page }) => {
  api.delay = 15_000
  await page.goto(URL)
  const notice = message(page, WAKING)
  await expect(notice).toBeVisible({ timeout: 10_000 })
  const viewport = page.viewportSize()
  const canvas = page.getByRole('img', { name: 'Speed Racer game area' })
  // In portrait the game resizes to make room.
  await expect
    .poll(async () => {
      const [note, game] = [await notice.boundingBox(), await canvas.boundingBox()]
      const onScreen = [note, game].every(
        (r) => r.x >= 0 && r.y >= 0 && r.x + r.width <= viewport.width && r.y + r.height <= viewport.height,
      )
      return onScreen && (note.y + note.height <= game.y || note.x + note.width <= game.x)
    })
    .toBe(true)
  await expect(playButton(page)).toBeInViewport({ ratio: 1 })

  // A run must not be resized, so the message waits for the next menu.
  await playButton(page).click()
  await expect(page.getByRole('button', { name: 'Pause game' })).toBeVisible()
  await expect(page.getByText(WAKING)).toBeHidden()
})

test.describe('on one device', () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile, 'does not depend on the device; runs once, on desktop')
  })

  test('a fast server shows no message', async ({ page }) => {
    await signIn(page)
    await page.goto(URL)
    await expectProfile(page)
    await page.waitForTimeout(4500)
    await expect(page.locator('.server-notice')).toBeEmpty()
  })

  test('a slow server shows the message, then the data', async ({ page }) => {
    api.delay = 6000
    await signIn(page)
    await page.goto(URL)
    await expect(message(page, WAKING)).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('.server-notice')).toBeEmpty({ timeout: 10_000 })
    await expectProfile(page)
  })

  test('an expired session signs out, with no message or retry', async ({ page }) => {
    api.status = 401
    let requests = 0
    page.on('request', (request) => request.url().endsWith('/api/players/me') && requests++)
    await signIn(page)
    await page.goto(URL)
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
    await page.waitForTimeout(1500)
    expect(requests).toBe(1)
    await expect(page.locator('.server-notice')).toBeEmpty()
  })

  test('opens on a second visit while the server is stopped, and continues once it starts', async ({ page }) => {
    await signIn(page)
    await visitAndCache(page)
    await stopServer()

    await page.goto(URL)
    await expect(playButton(page)).toBeVisible()
    await expect(message(page, RETRYING)).toBeVisible()

    await startServer()
    await expect(page.locator('.server-notice')).toBeEmpty({ timeout: 20_000 })
    await expectProfile(page)
  })

  test('says when the player is offline, and continues when connected', async ({ page, context }) => {
    await signIn(page)
    await visitAndCache(page)
    await context.setOffline(true)
    await page.reload()
    await expect(message(page, OFFLINE)).toBeVisible()
    await expect(page.getByText(RETRYING)).toHaveCount(0)
    await context.setOffline(false)
    await expect(page.locator('.server-notice')).toBeEmpty()
    await expectProfile(page)
  })
})
