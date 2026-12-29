// Request limits count visitors, not the host's proxies.
import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { loadConfig } from '../src/config/env.js'
import { testConfig } from './helpers.js'

const LIMIT = 2

function limitedApp(overrides) {
  const config = testConfig(overrides)
  config.rateLimits.reads.limit = LIMIT
  config.rateLimits.auth.limit = LIMIT
  return createApp(config)
}

let app

/** A limited request that needs no database: 401 when let through. */
const visit = async (headers) => (await request(app).get('/api/players/me').set(headers)).status

describe('behind Cloudflare (production)', () => {
  // One proxy trusted, as on Render: the last forwarded address is a proxy.
  beforeEach(() => {
    app = limitedApp({ visitorIpHeader: 'cf-connecting-ip', trustProxy: 1 })
  })

  it('gives each visitor their own count behind the same proxy', async () => {
    const first = { 'CF-Connecting-IP': '198.51.100.1', 'X-Forwarded-For': '10.0.0.1' }
    const second = { 'CF-Connecting-IP': '198.51.100.2', 'X-Forwarded-For': '10.0.0.1' }
    expect([await visit(first), await visit(first), await visit(first)]).toEqual([401, 401, 429])
    expect(await visit(second)).toBe(401)
  })

  it('keeps one count for a visitor who comes through several proxies', async () => {
    const via = (proxy) => ({ 'CF-Connecting-IP': '198.51.100.1', 'X-Forwarded-For': proxy })
    expect([await visit(via('10.0.0.1')), await visit(via('10.0.0.2')), await visit(via('10.0.0.3'))]).toEqual([401, 401, 429])
  })

  it('does not start a new count for a faked X-Forwarded-For', async () => {
    const fake = (n) => ({ 'CF-Connecting-IP': '198.51.100.1', 'X-Forwarded-For': `203.0.113.${n}` })
    expect([await visit(fake(1)), await visit(fake(2)), await visit(fake(3))]).toEqual([401, 401, 429])
  })

  it('counts an IPv6 visitor by network', async () => {
    const from = (end) => ({ 'CF-Connecting-IP': `2001:db8:1:1::${end}` })
    expect([await visit(from(1)), await visit(from(2)), await visit(from(3))]).toEqual([401, 401, 429])
    expect(await visit({ 'CF-Connecting-IP': '2001:db8:ffff:1::1' })).toBe(401)
  })

  it('falls back to the connection address when the header is missing or not an address', async () => {
    const odd = [{}, { 'CF-Connecting-IP': 'not-an-address' }, { 'CF-Connecting-IP': '' }]
    const statuses = []
    for (const headers of odd) statuses.push(await visit(headers))
    expect(statuses).toEqual([401, 401, 429])
  })

  it('limits sign-in attempts per visitor', async () => {
    const attempt = async (ip) =>
      (await request(app).post('/api/auth/login').set({ 'CF-Connecting-IP': ip, 'X-Forwarded-For': '10.0.0.1' }).send({})).status
    expect([await attempt('198.51.100.1'), await attempt('198.51.100.1'), await attempt('198.51.100.1')]).toEqual([400, 400, 429])
    expect(await attempt('198.51.100.2')).toBe(400)
  })
})

describe('without Cloudflare (development)', () => {
  it('ignores the header, which anyone could send', async () => {
    app = limitedApp()
    const fake = (n) => ({ 'CF-Connecting-IP': `203.0.113.${n}` })
    expect([await visit(fake(1)), await visit(fake(2)), await visit(fake(3))]).toEqual([401, 401, 429])
  })
})

it('uses the Cloudflare header only in production', () => {
  const env = { MONGODB_URI: 'mongodb://unused' }
  expect(loadConfig(env).visitorIpHeader).toBeNull()
  const production = loadConfig({ ...env, NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40), CORS_ORIGINS: 'https://a.example' })
  expect(production.visitorIpHeader).toBe('cf-connecting-ip')
})
