// One service for everything: the server also serves the built frontend.
// Uses a small fake build in a temporary folder, so no real one is needed.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { loadConfig } from '../src/config/env.js'
import { attachMultiplayer } from '../src/realtime/MultiplayerServer.js'
import { TEST_ORIGIN, newUser, testConfig, useTestDatabase } from './helpers.js'

const OTHER_SITE = 'https://evil.example'
const SECRET = 'top-secret-value'
const PAGE = '<!doctype html><title>Test build</title>'

let root
let clientDir
let app

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), 'speed-racer-build-'))
  clientDir = path.join(root, 'dist')
  mkdirSync(path.join(clientDir, 'assets'), { recursive: true })
  mkdirSync(path.join(clientDir, 'icons'))
  const files = {
    'index.html': PAGE,
    'sw.js': '// service worker',
    'manifest.webmanifest': '{}',
    'favicon.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
    'icons/icon-192.png': 'png',
    'assets/index-abc123.js': '// app',
    '.env': SECRET,
    '../outside.txt': SECRET,
  }
  for (const [name, content] of Object.entries(files)) writeFileSync(path.join(clientDir, name), content)
  app = createApp(testConfig({ clientDir }))
})

afterAll(() => rmSync(root, { recursive: true, force: true }))

describe('pages', () => {
  it.each(['/', '/?room=ABC234', '/some/page', '/some/page/', '/index.html'])('serves the game at %s', async (url) => {
    const res = await request(app).get(url)
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toMatch(/^text\/html/)
    expect(res.headers['cache-control']).toBe('no-cache')
    expect(res.text).toBe(PAGE)
  })

  it('answers HEAD, and 304 when the page has not changed', async () => {
    const head = await request(app).head('/')
    expect(head.status).toBe(200)
    const again = await request(app).get('/').set('If-None-Match', head.headers.etag)
    expect(again.status).toBe(304)
  })

  it('allows only this site in the page security headers', async () => {
    const { headers } = await request(app).get('/')
    const policy = headers['content-security-policy']
    expect(policy).toContain("default-src 'self'")
    expect(policy).toContain("script-src 'self'")
    expect(policy).toContain("connect-src 'self'")
    expect(policy).toContain("frame-ancestors 'none'")
    expect(policy).not.toMatch(/https?:|unsafe|\*/)
    expect(headers['x-frame-options']).toBe('DENY')
    expect(headers['x-content-type-options']).toBe('nosniff')
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin')
    expect(headers['permissions-policy']).toContain('camera=()')
    expect(headers['x-powered-by']).toBeUndefined()
  })
})

describe('files', () => {
  it('caches hashed assets for a year', async () => {
    const res = await request(app).get('/assets/index-abc123.js')
    expect(res.status).toBe(200)
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable')
  })

  it.each(['/sw.js', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png'])(
    'always rechecks %s',
    async (url) => {
      const res = await request(app).get(url)
      expect(res.status).toBe(200)
      expect(res.headers['cache-control']).toBe('no-cache')
    },
  )

  it('answers a failed precondition as a client error that is not cached', async () => {
    const res = await request(app).get('/assets/index-abc123.js').set('If-Match', '"other"')
    expect(res.status).toBe(412)
    expect(res.headers['cache-control']).toBe('no-store')
  })
})

describe('addresses that do not exist', () => {
  it.each([
    ['unknown API address', '/api/nope'],
    ['the API root', '/api'],
    ['API address in capitals', '/API/nope'],
    ['encoded API address', '/%61pi/nope'],
    ['missing asset', '/assets/index-old999.js'],
    ['missing asset without an extension', '/assets/nope'],
    ['the assets folder', '/assets/'],
    ['missing icon', '/icons/nope'],
    ['missing file', '/nope.png'],
    ['dotfile that exists', '/.env'],
    ['encoded dotfile', '/%2eenv'],
    ['dotfile in a folder', '/some/.git/config'],
    ['file outside the build', '/..%2foutside.txt'],
    ['file outside the build, with backslashes', '/..%5coutside.txt'],
    ['malformed address', '/%E0%A4%A'],
    ['malformed asset address', '/assets/%E0%A4%A'],
    ['malformed API address', '/api/%E0%A4%A'],
    ['null byte', '/%00'],
  ])('returns an uncached JSON 404 for %s', async (_name, url) => {
    const res = await request(app).get(url)
    expect(res.status).toBe(404)
    expect(res.body.error).toBe('not_found')
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.text).not.toContain(SECRET)
  })

  it('does not leave the build folder for an address sent with raw dots', async () => {
    // supertest tidies up such an address, so send it as it is.
    const server = createServer(app)
    await new Promise((resolve) => server.listen(0, resolve))
    try {
      const status = await new Promise((resolve, reject) => {
        const req = httpRequest({ port: server.address().port, path: '/../outside.txt' }, (res) => {
          res.resume()
          resolve(res.statusCode)
        })
        req.on('error', reject)
        req.end()
      })
      expect(status).toBe(404)
    } finally {
      server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it('returns 404 for other methods on a page', async () => {
    expect((await request(app).post('/')).status).toBe(404)
  })
})

describe('API-only mode', () => {
  it.each([
    ['without a client folder', () => null],
    ['when the folder has no build', () => path.join(root, 'missing')],
  ])('serves no pages %s', async (_name, dir) => {
    const apiOnly = createApp(testConfig({ clientDir: dir() }))
    for (const url of ['/', '/some/page', '/index.html']) {
      const res = await request(apiOnly).get(url)
      expect(res.status, url).toBe(404)
      expect(res.body.error).toBe('not_found')
    }
  })

  it('serves the frontend only in production', () => {
    const env = { MONGODB_URI: 'mongodb://unused' }
    expect(loadConfig(env).clientDir).toBeNull()
    const production = loadConfig({ ...env, NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40), CORS_ORIGINS: TEST_ORIGIN })
    expect(production.clientDir).toBe(path.resolve(import.meta.dirname, '../../client/dist'))
  })
})

describe('the API beside the pages', () => {
  useTestDatabase()

  it('keeps its own strict headers', async () => {
    const res = await request(app).get('/api/health')
    expect(res.status).toBe(200)
    expect(res.headers['content-security-policy']).toContain("default-src 'self'")
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN')
    expect(res.headers['referrer-policy']).toBe('no-referrer')
  })

  it('does not apply CORS or the request limit to pages and files', async () => {
    const config = testConfig({ clientDir })
    config.rateLimits.reads.limit = 2
    const limited = createApp(config)
    for (let i = 0; i < 5; i++) {
      for (const url of ['/', '/assets/index-abc123.js']) {
        const res = await request(limited).get(url).set('Origin', OTHER_SITE)
        expect(res.status).toBe(200)
        expect(res.headers.ratelimit).toBeUndefined()
      }
    }
    const statuses = []
    for (let i = 0; i < 3; i++) statuses.push((await request(limited).get('/api/leaderboard')).status)
    expect(statuses).toEqual([200, 200, 429])
  })

  it('lets the game sign in, and gives other sites no permission to', async () => {
    const user = newUser()
    const signUp = await request(app).post('/api/auth/register').set('Origin', TEST_ORIGIN).send(user)
    expect(signUp.status).toBe(201)

    const credentials = { login: user.username, password: user.password }
    const own = await request(app).post('/api/auth/login').set('Origin', TEST_ORIGIN).send(credentials)
    expect(own.status).toBe(200)
    expect(own.headers['access-control-allow-origin']).toBe(TEST_ORIGIN)

    // A browser asks first (preflight) before another site may post JSON,
    // and without this header it neither sends the request nor shares a reply.
    const preflight = (origin) =>
      request(app)
        .options('/api/auth/login')
        .set({ Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' })
    expect((await preflight(TEST_ORIGIN)).headers['access-control-allow-origin']).toBe(TEST_ORIGIN)
    expect((await preflight(OTHER_SITE)).headers['access-control-allow-origin']).toBeUndefined()
    const other = await request(app).post('/api/auth/login').set('Origin', OTHER_SITE).send(credentials)
    expect(other.headers['access-control-allow-origin']).toBeUndefined()
  })
})

describe('multiplayer beside the pages', () => {
  it('connects from the game and refuses other sites', async () => {
    const config = testConfig({ clientDir })
    const server = createServer(createApp(config))
    const multiplayer = attachMultiplayer(server, config)
    await new Promise((resolve) => server.listen(0, resolve))
    try {
      const open = (origin) => request(server).get('/socket.io/?EIO=4&transport=polling').set('Origin', origin)
      const own = await open(TEST_ORIGIN)
      expect(own.status).toBe(200)
      expect(own.text).toContain('"upgrades":["websocket"]')
      expect((await open(OTHER_SITE)).status).toBe(403)
      expect((await request(server).get('/')).text).toBe(PAGE)
    } finally {
      await multiplayer.close()
    }
  })
})
