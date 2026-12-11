// Generates the PWA icons as pixel art: the player's car on a stretch of
// road. Uses only Node built-ins (a tiny PNG encoder on top of zlib), so it
// needs no image libraries. Run with: npm run icons
//
// Output (client/public/icons/):
//   icon-192.png, icon-512.png   regular icons
//   maskable-512.png             content kept inside the 80% safe zone
//   apple-touch-icon.png         180x180 for iOS home screens

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32, deflateSync } from 'node:zlib'
import { CAR_MAPS } from '../src/game/render/sprites.js'

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons')
const GRID = 32

const COLORS = {
  background: '#0b0d17',
  grass: '#16351f',
  road: '#4a4d57',
  edge: '#e8e8e8',
  dash: '#f4f4f4',
  kerbA: '#d93a3a',
  kerbB: '#f4f4f4',
}

const CAR = {
  B: '#2ec4ff',
  D: '#1e7fa6', // body shade (65% of B)
  S: '#ffffff',
  W: '#1b2433',
  T: '#111111',
  K: '#262626',
  L: '#fff6b0',
  R: '#ff3b3b',
  A: '#ffd23f',
  O: '#ffffff',
}

function hexToRgba(hex) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255]
}

/** Draws the 32x32 icon artwork as a grid of hex colours. */
function drawArtwork() {
  const grid = Array.from({ length: GRID }, () => new Array(GRID).fill(COLORS.grass))
  const set = (x, y, color) => {
    if (x >= 0 && x < GRID && y >= 0 && y < GRID) grid[y][x] = color
  }

  const roadLeft = 7
  const roadRight = 24 // inclusive
  for (let y = 0; y < GRID; y++) {
    // Red and white kerbs in 4-pixel blocks.
    const kerb = Math.floor(y / 4) % 2 === 0 ? COLORS.kerbA : COLORS.kerbB
    set(roadLeft - 2, y, kerb)
    set(roadLeft - 1, y, kerb)
    set(roadRight + 1, y, kerb)
    set(roadRight + 2, y, kerb)
    for (let x = roadLeft; x <= roadRight; x++) set(x, y, COLORS.road)
    set(roadLeft, y, COLORS.edge)
    set(roadRight, y, COLORS.edge)
    // Dashed lane dividers: 3 on, 2 off.
    if (y % 5 < 3) {
      set(13, y, COLORS.dash)
      set(18, y, COLORS.dash)
    }
  }

  const car = CAR_MAPS.nova
  const carX = Math.floor((GRID - car[0].length) / 2)
  const carY = Math.floor((GRID - car.length) / 2)
  car.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = CAR[row[x]]
      if (color) set(carX + x, carY + y, color)
    }
  })
  return grid
}

/**
 * Renders the artwork at `scale` pixels per grid cell, centred on a square
 * canvas of `size` pixels filled with the background colour.
 */
function render(artwork, size, scale) {
  const pixels = Buffer.alloc(size * size * 4)
  const bg = hexToRgba(COLORS.background)
  const offset = Math.floor((size - GRID * scale) / 2)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = Math.floor((x - offset) / scale)
      const gy = Math.floor((y - offset) / scale)
      const inside = x >= offset && y >= offset && gx < GRID && gy < GRID
      const rgba = inside ? hexToRgba(artwork[gy][gx]) : bg
      pixels.set(rgba, (y * size + x) * 4)
    }
  }
  return encodePng(size, size, pixels)
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(typeAndData))
  return Buffer.concat([length, typeAndData, crc])
}

function encodePng(width, height, rgba) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // bit depth
  header[9] = 6 // colour type: RGBA
  // Each scanline starts with filter type 0 (none).
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const artwork = drawArtwork()
const icons = [
  // name, canvas size, pixels per grid cell
  ['icon-192.png', 192, 6],
  ['icon-512.png', 512, 16],
  // 32 x 12 = 384 px of artwork in 512: 75%, inside the 80% maskable safe zone.
  ['maskable-512.png', 512, 12],
  // 32 x 5 = 160 px of artwork in 180.
  ['apple-touch-icon.png', 180, 5],
]

mkdirSync(OUT_DIR, { recursive: true })
for (const [name, size, scale] of icons) {
  writeFileSync(join(OUT_DIR, name), render(artwork, size, scale))
  console.log(`wrote icons/${name} (${size}x${size})`)
}
