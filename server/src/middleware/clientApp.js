import { existsSync } from 'node:fs'
import path from 'node:path'
import express, { Router } from 'express'
import helmet from 'helmet'

const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000

// Everything the game loads comes from this address (fonts, images and
// sounds included), so nothing else is allowed. Matches the policy that
// client/vite.config.js puts in index.html, plus frame-ancestors, which
// only works as a header. 'self' also covers the multiplayer WebSocket.
const pageHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      workerSrc: ["'self'"],
      manifestSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
    },
  },
  xFrameOptions: { action: 'deny' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
})

/** True when dir holds a built frontend. */
export function hasClientBuild(dir) {
  return Boolean(dir) && existsSync(path.join(dir, 'index.html'))
}

/** The decoded path, or null when it is malformed (such as /%E0%A4%A). */
function decodePath(pathname) {
  try {
    const decoded = decodeURIComponent(pathname)
    return decoded.includes('\0') ? null : decoded
  } catch {
    return null
  }
}

/** Page addresses have no file extension and are not in a folder of files. */
function isPage(pathname) {
  return !/^\/(assets|icons)(\/|$)/i.test(pathname) && !path.posix.basename(pathname).includes('.')
}

/**
 * Serves the built frontend from dir: its files, and index.html for page
 * addresses so refreshing any page works. Anything else (API addresses,
 * missing files, dotfiles, malformed addresses) is passed on and ends as a
 * 404, never as index.html.
 */
export function createClientApp(dir) {
  const router = Router()

  router.use((req, res, next) => {
    const pathname = decodePath(req.path)
    const isOurs =
      (req.method === 'GET' || req.method === 'HEAD') &&
      pathname !== null &&
      !/^\/(api|socket\.io)(\/|$)/i.test(pathname) &&
      !/[/\\]\./.test(pathname)
    // 'router' leaves this router, back to the rest of the app.
    if (!isOurs) return next('router')
    res.locals.isPage = isPage(pathname)
    next()
  })

  router.use(pageHeaders, (req, res, next) => {
    res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()')
    next()
  })

  // Vite puts a content hash in every file name in assets/, so those never
  // change. Everything else is checked for a new version each time.
  const options = { index: false, redirect: false, acceptRanges: false }
  router.use('/assets', express.static(path.join(dir, 'assets'), { ...options, maxAge: ONE_YEAR_MS, immutable: true }))
  router.use(express.static(dir, { ...options, setHeaders: (res) => res.set('Cache-Control', 'no-cache') }))

  router.use((req, res, next) => {
    if (!res.locals.isPage) return next()
    res.set('Cache-Control', 'no-cache')
    res.sendFile('index.html', { root: dir, cacheControl: false, acceptRanges: false })
  })

  return router
}
