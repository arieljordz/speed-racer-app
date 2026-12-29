import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const THEME_COLOR = '#0b0d17'

/**
 * Adds a Content Security Policy to the production index.html. The page
 * has no inline scripts or styles, so everything is limited to this site,
 * plus the API origin when the API is on another address. (VITE_API_URL=/
 * means this address, which 'self' covers, WebSocket included. The dev server
 * needs inline scripts and websockets, so this is build-only.)
 */
function contentSecurityPolicy(apiUrl) {
  const connect = ["'self'"]
  if (apiUrl && apiUrl !== '/') {
    const api = new URL(apiUrl)
    connect.push(api.origin)
    // Multiplayer uses a WebSocket to the same host.
    connect.push(`${api.protocol === 'https:' ? 'wss:' : 'ws:'}//${api.host}`)
  }
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    `connect-src ${connect.join(' ')}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
  return {
    name: 'retro-racing-csp',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' },
    ],
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    contentSecurityPolicy(loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL ?? process.env.VITE_API_URL),
    VitePWA({
      // Never reload on its own: the app asks the player first, so an
      // update cannot interrupt a run (see UpdatePrompt.jsx).
      registerType: 'prompt',
      // Registration happens in the app via virtual:pwa-register/react.
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'Speed Racer',
        short_name: 'Speed Racer',
        description: 'A pixel-art arcade lane racer. Dodge traffic, go faster, beat your best.',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: THEME_COLOR,
        background_color: THEME_COLOR,
        categories: ['games'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache everything the game needs, so it starts offline after
        // the first visit.
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,woff2}'],
        navigateFallback: 'index.html',
        // Never answer API or file addresses with the cached page.
        navigateFallbackDenylist: [/^\/(api|socket\.io)(\/|\?|$)/i, /^[^?]*\.[^/?]*(\?|$)/],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.{js,jsx}'],
  },
}))
