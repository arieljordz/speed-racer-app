// Generates the PWA icons from the game's own 3D car: the default racer
// (Nova) on a slice of road, in front of a sunburst. The car needs WebGL,
// so the icons are rendered in headless Chromium through Playwright
// (already a dev dependency for the e2e tests).
// Run with: npm run icons   (first time: npx playwright install chromium)
//
// Output (client/public/icons/):
//   icon-192.png, icon-512.png   regular icons, with rounded corners
//   maskable-512.png             full square; the car is in the safe zone
//   apple-touch-icon.png         180x180 full square for iOS home screens
//
// public/favicon.svg is drawn by hand: a tab icon is too small for this
// much detail. Keep its colours in step with these.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const CLIENT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(CLIENT_DIR, 'public', 'icons')
// A made-up origin: requests to it are answered from client/ on disk, so
// the page can import the game's ES modules without a dev server.
const ORIGIN = 'http://icons.local'
const PAGE = `<!doctype html><title>icons</title><script type="importmap">
{ "imports": { "three": "/node_modules/three/build/three.module.js", "three/addons/": "/node_modules/three/examples/jsm/" } }
</script>`

const icons = [
  // zoom: how large the car is drawn; corner: rounding, as a share of the size
  { name: 'icon-192.png', size: 192, zoom: 1, corner: 0.2 },
  { name: 'icon-512.png', size: 512, zoom: 1, corner: 0.2 },
  // Launchers may cut everything outside a circle 80% of the size.
  { name: 'maskable-512.png', size: 512, zoom: 0.75, corner: 0 },
  // iOS rounds the corners itself.
  { name: 'apple-touch-icon.png', size: 180, zoom: 0.95, corner: 0 },
]

/** Runs in the page: draws one icon and returns it as a PNG data URL. */
async function drawIcon({ size, zoom, corner }) {
  const THREE = await import('three')
  const { COLORS } = await import('/src/game/config/gameConfig.js')
  const { RACERS } = await import('/src/game/config/racers.js')
  const { CAR_BOX } = await import('/src/game/render/sprites.js')
  const { CarFactory } = await import('/src/game/render3d/Car3D.js')
  const { createOutlineMaterial, createShadowMaterial, createToonMaterial } = await import('/src/game/render3d/materials.js')

  // Drawn large, then shrunk, so small icons stay smooth.
  const BIG = 1024
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setSize(BIG, BIG, false)
  const scene = new THREE.Scene()
  const sun = new THREE.DirectionalLight('#fff6e0', 2.3)
  sun.position.set(-0.55, 1, 0.75)
  scene.add(sun, new THREE.HemisphereLight('#ffffff', '#8fa0b8', 0.95))
  const camera = new THREE.PerspectiveCamera(24, 1, 10, 600)
  camera.position.set(0, 47, 78)
  camera.lookAt(0, 4, 0)
  camera.zoom = 1.12 * zoom
  camera.updateProjectionMatrix()

  const view = new THREE.Group()
  view.rotation.y = 2.55
  scene.add(view)
  // Flat strips of road, each layer a little above the one before.
  const LENGTH = 260
  const strip = (color, height, x, z, width, length) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color }))
    mesh.position.set(x, height, z)
    view.add(mesh)
  }
  strip(COLORS.outline, -0.5, 0, 0, 43, LENGTH)
  strip(COLORS.kerbB, -0.4, 0, 0, 41, LENGTH)
  for (let z = -LENGTH / 2; z < LENGTH / 2; z += 12) strip(COLORS.kerbA, -0.3, 0, z, 41, 6)
  strip(COLORS.outline, -0.2, 0, 0, 34.4, LENGTH)
  strip(COLORS.road, -0.1, 0, 0, 33, LENGTH)
  for (let z = -LENGTH / 2; z < LENGTH / 2; z += 16) {
    for (const x of [-13, 13]) strip(COLORS.laneDash, 0, x, z, 1.6, 9)
  }

  const factory = new CarFactory({ toon: createToonMaterial(), outline: createOutlineMaterial(), shadow: createShadowMaterial() })
  const car = factory.create()
  car.setLook(RACERS[0].model, RACERS[0].colors)
  car.place(90, 320 - CAR_BOX.height / 2, 0)
  view.add(car.group)
  renderer.render(scene, camera)

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.beginPath()
  ctx.roundRect(0, 0, size, size, size * corner)
  ctx.clip()
  // Sunburst behind the car.
  const middle = size / 2
  const glow = ctx.createRadialGradient(middle, middle, 0, middle, middle, size * 0.72)
  glow.addColorStop(0, '#ffe98a')
  glow.addColorStop(0.55, '#ffd23f')
  glow.addColorStop(1, '#ffb21f')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = 'rgba(255, 140, 26, 0.5)'
  const RAYS = 12
  for (let i = 0; i < RAYS; i++) {
    const angle = (i / RAYS) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(middle, middle)
    ctx.arc(middle, middle, size, angle, angle + Math.PI / RAYS)
    ctx.fill()
  }
  ctx.drawImage(renderer.domElement, 0, 0, size, size)
  renderer.dispose()
  renderer.forceContextLoss()
  return canvas.toDataURL('image/png')
}

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.route(`${ORIGIN}/**`, (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname)
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: PAGE })
    const file = normalize(join(CLIENT_DIR, path))
    if (!file.startsWith(CLIENT_DIR)) return route.abort()
    return route.fulfill({ contentType: 'text/javascript', body: readFileSync(file) })
  })
  await page.goto(`${ORIGIN}/`)

  mkdirSync(OUT_DIR, { recursive: true })
  for (const icon of icons) {
    const dataUrl = await page.evaluate(drawIcon, icon)
    writeFileSync(join(OUT_DIR, icon.name), Buffer.from(dataUrl.split(',')[1], 'base64'))
    console.log(`wrote icons/${icon.name} (${icon.size}x${icon.size})`)
  }
} finally {
  await browser.close()
}
