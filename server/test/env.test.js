import { describe, expect, it } from 'vitest'
import { loadConfig } from '../src/config/env.js'

const SECRET = 'a'.repeat(40)

describe('loadConfig', () => {
  it('uses safe development defaults', () => {
    const config = loadConfig({ MONGODB_URI: 'mongodb://localhost/test' })
    expect(config.isProduction).toBe(false)
    expect(config.port).toBe(4000)
    expect(config.corsOrigins).toEqual(['http://localhost:5173', 'http://localhost:4173'])
    expect(config.jwtSecret.length).toBeGreaterThanOrEqual(32)
  })

  it('requires secrets and origins in production', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/MONGODB_URI[\s\S]*JWT_SECRET[\s\S]*CORS_ORIGINS/)
  })

  it('rejects a short JWT secret', () => {
    expect(() => loadConfig({ MONGODB_URI: 'mongodb://x', JWT_SECRET: 'short' })).toThrow(/at least 32/)
  })

  it('parses a list of CORS origins and trims trailing slashes', () => {
    const config = loadConfig({
      NODE_ENV: 'production',
      MONGODB_URI: 'mongodb://x',
      JWT_SECRET: SECRET,
      CORS_ORIGINS: 'https://retro-racing.vercel.app/, https://example.com',
    })
    expect(config.corsOrigins).toEqual(['https://retro-racing.vercel.app', 'https://example.com'])
    expect(config.trustProxy).toBe(1)
  })
})
