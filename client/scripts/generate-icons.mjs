// Generates the PWA icons from the game's own cartoon drawing code: the
// default racer (Nova) on a stretch of road. The drawing code uses the
// browser Canvas API, so the icons are rendered in headless Chromium
// through Playwright (already a dev dependency for the e2e tests).
// Run with: npm run icons   (first time: npx playwright install chromium)
//
// Output (client/public/icons/):
//   icon-192.png, icon-512.png   regular icons
//   maskable-512.png             content kept inside the 80% safe zone
//   apple-touch-icon.png         180x180 for iOS home screens

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const CLIENT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(CLIENT_DIR, 'public', 'icons')
// A made-up origin: requests to it are answered from client/ on disk, so
// the page can import the game's ES modules without a dev server.
const ORIGIN = 'http://icons.local'

const icons = [
  // name, canvas size, share of the canvas used by the artwork
  ['icon-192.png', 192, 1],
  ['icon-512.png', 512, 1],
  // Artwork in the middle 75%: inside the 80% maskable safe zone.
  ['maskable-512.png', 512, 0.75],
  ['apple-touch-icon.png', 180, 0.9],
]

/** Runs in the page: draws one icon and returns it as a PNG data URL. */
async function drawIcon([size, fill]) {
  const { COLORS } = await import('/src/game/config/gameConfig.js')
  const { RACERS } = await import('/src/game/config/racers.js')
  const { drawRacer, drawScenery } = await import('/src/game/render/sprites.js')

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = COLORS.background
  ctx.fillRect(0, 0, size, size)

  // The artwork is a 40 x 40 world-unit scene, centred.
  const SCENE = 40
  const art = size * fill
  const scale = art / SCENE
  ctx.translate((size - art) / 2, (size - art) / 2)
  ctx.scale(scale, scale)
  ctx.beginPath()
  ctx.roundRect(0, 0, SCENE, SCENE, fill < 1 ? 6 : 0)
  ctx.clip()

  ctx.fillStyle = COLORS.grass
  ctx.fillRect(0, 0, SCENE, SCENE)
  const roadLeft = 7
  const roadWidth = 26
  // Kerbs, asphalt, edge lines and lane dashes.
  ctx.fillStyle = COLORS.kerbB
  ctx.fillRect(roadLeft - 2.5, 0, roadWidth + 5, SCENE)
  ctx.fillStyle = COLORS.kerbA
  for (let y = -2; y < SCENE; y += 8) {
    ctx.beginPath()
    ctx.roundRect(roadLeft - 2.2, y, 1.9, 3.6, 0.8)
    ctx.roundRect(roadLeft + roadWidth + 0.3, y, 1.9, 3.6, 0.8)
    ctx.fill()
  }
  ctx.fillStyle = COLORS.road
  ctx.fillRect(roadLeft, 0, roadWidth, SCENE)
  ctx.fillStyle = COLORS.edgeLine
  ctx.fillRect(roadLeft + 1, 0, 0.8, SCENE)
  ctx.fillRect(roadLeft + roadWidth - 1.8, 0, 0.8, SCENE)
  ctx.fillStyle = COLORS.laneDash
  for (const x of [roadLeft + 4, roadLeft + roadWidth - 5]) {
    for (let y = -3; y < SCENE; y += 10) {
      ctx.beginPath()
      ctx.roundRect(x, y, 1, 6, 0.5)
      ctx.fill()
    }
  }
  drawScenery(ctx, 'bush', -3, 4)
  drawScenery(ctx, 'tree', 33, 22)

  drawRacer(ctx, RACERS[0], SCENE / 2, 4, 20, 32)
  return canvas.toDataURL('image/png')
}

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.route(`${ORIGIN}/**`, (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname)
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>icons</title>' })
    const file = normalize(join(CLIENT_DIR, path))
    if (!file.startsWith(CLIENT_DIR)) return route.abort()
    return route.fulfill({ contentType: 'text/javascript', body: readFileSync(file) })
  })
  await page.goto(`${ORIGIN}/`)

  mkdirSync(OUT_DIR, { recursive: true })
  for (const [name, size, fill] of icons) {
    const dataUrl = await page.evaluate(drawIcon, [size, fill])
    writeFileSync(join(OUT_DIR, name), Buffer.from(dataUrl.split(',')[1], 'base64'))
    console.log(`wrote icons/${name} (${size}x${size})`)
  }
} finally {
  await browser.close()
}
