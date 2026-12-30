import { defineConfig, devices } from '@playwright/test'

const PORT = 4173

// Headless Chromium draws WebGL on the CPU by default, which is far too slow
// for the 3D view. Use the graphics card.
const GPU_ARGS = ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])]

// End-to-end tests run against the production build (`vite preview`),
// because the service worker only exists in production builds.
export default defineConfig({
  testDir: 'tests/e2e',
  // One test, in one browser, at a time: each runs a live 3D game, and
  // several at once make an ordinary PC lag.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  // Five device profiles each run live game loops; give slower machines room.
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    launchOptions: { args: GPU_ARGS },
  },
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  // Only Chromium is installed for tests; device profiles that default to
  // WebKit are switched to Chromium with the same size and touch support.
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    { name: 'mobile-landscape', use: { ...devices['Pixel 7 landscape'] } },
    { name: 'tablet', use: { ...devices['iPad (gen 7)'], browserName: 'chromium' } },
    { name: 'small-phone', use: { ...devices['iPhone SE'], browserName: 'chromium' } },
  ],
})
