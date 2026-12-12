import mongoose from 'mongoose'
import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { TEST_ORIGIN, createTestApp, newUser, plausibleRun, useTestDatabase } from './helpers.js'

useTestDatabase()

async function register(app, user = newUser()) {
  const res = await request(app).post('/api/auth/register').send(user)
  expect(res.status).toBe(201)
  return { ...res.body, credentials: user }
}

const bearer = (token) => ({ Authorization: `Bearer ${token}` })

describe('health and basics', () => {
  it('reports health', async () => {
    const res = await request(createTestApp()).get('/api/health')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ok' })
  })

  it('reports unavailable while the database is down', async () => {
    const spy = vi.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(0)
    try {
      const res = await request(createTestApp()).get('/api/health')
      expect(res.status).toBe(503)
      expect(res.body).toEqual({ status: 'unavailable' })
    } finally {
      spy.mockRestore()
    }
  })

  it('sets security headers and hides the framework', async () => {
    const res = await request(createTestApp()).get('/api/health')
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.headers['x-powered-by']).toBeUndefined()
  })

  it('returns JSON 404s for unknown routes', async () => {
    const res = await request(createTestApp()).get('/api/nope')
    expect(res.status).toBe(404)
    expect(res.body.error).toBe('not_found')
  })

  it('rejects malformed and oversized JSON', async () => {
    const app = createTestApp()
    const bad = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"login":')
    expect(bad.status).toBe(400)
    expect(bad.body.error).toBe('invalid_json')

    const big = await request(app)
      .post('/api/auth/login')
      .send({ login: 'x'.repeat(20_000), password: 'y' })
    expect(big.status).toBe(413)
  })
})

describe('CORS', () => {
  it('allows the configured frontend origin', async () => {
    const res = await request(createTestApp()).get('/api/health').set('Origin', TEST_ORIGIN)
    expect(res.headers['access-control-allow-origin']).toBe(TEST_ORIGIN)
  })

  it('does not allow other origins', async () => {
    const res = await request(createTestApp()).get('/api/health').set('Origin', 'https://evil.example')
    expect(res.headers['access-control-allow-origin']).toBeUndefined()
  })
})

describe('registration', () => {
  it('creates an account and returns a token without private fields', async () => {
    const { token, user, player } = await register(createTestApp())
    expect(token).toEqual(expect.any(String))
    expect(user).toMatchObject({ id: expect.any(String), username: expect.stringMatching(/^racer_/) })
    expect(user.email).toBeUndefined()
    expect(user.passwordHash).toBeUndefined()
    expect(player).toMatchObject({ totalGames: 0, bestScore: 0, unlockedCars: ['classic'] })
  })

  it('rejects a username that differs only in case', async () => {
    const app = createTestApp()
    await register(app, newUser({ username: 'SpeedyAce' }))
    const res = await request(app).post('/api/auth/register').send(newUser({ username: 'speedyace' }))
    expect(res.status).toBe(409)
    expect(res.body.details.field).toBe('username')
  })

  it('rejects a duplicate email in any case', async () => {
    const app = createTestApp()
    await register(app, newUser({ email: 'same@example.com' }))
    const res = await request(app).post('/api/auth/register').send(newUser({ email: 'SAME@example.com' }))
    expect(res.status).toBe(409)
    expect(res.body.details.field).toBe('email')
  })

  it('validates input with field-level messages', async () => {
    const app = createTestApp()
    for (const [field, value] of [
      ['username', 'ab'],
      ['username', 'has space'],
      ['email', 'not-an-email'],
      ['password', 'short'],
    ]) {
      const res = await request(app)
        .post('/api/auth/register')
        .send(newUser({ [field]: value }))
      expect(res.status, `${field}=${value}`).toBe(400)
      expect(res.body.details[0].field).toBe(field)
    }
  })

  it('rejects unknown fields', async () => {
    const res = await request(createTestApp())
      .post('/api/auth/register')
      .send({ ...newUser(), isAdmin: true })
    expect(res.status).toBe(400)
  })
})

describe('login', () => {
  it('signs in with username or email, in any case', async () => {
    const app = createTestApp()
    const { credentials } = await register(app, newUser({ username: 'Turbo', email: 'turbo@example.com' }))
    for (const login of ['Turbo', 'turbo', 'TURBO@example.com']) {
      const res = await request(app).post('/api/auth/login').send({ login, password: credentials.password })
      expect(res.status, login).toBe(200)
      expect(res.body.user.username).toBe('Turbo')
    }
  })

  it('gives the same answer for a wrong password and an unknown user', async () => {
    const app = createTestApp()
    const { credentials } = await register(app)
    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ login: credentials.username, password: 'wrong-password' })
    const unknownUser = await request(app).post('/api/auth/login').send({ login: 'nobody_here', password: 'whatever' })
    expect(wrongPassword.status).toBe(401)
    expect(unknownUser.status).toBe(401)
    expect(wrongPassword.body).toEqual(unknownUser.body)
  })

  it('blocks MongoDB operator injection', async () => {
    const res = await request(createTestApp())
      .post('/api/auth/login')
      .send({ login: { $gt: '' }, password: { $gt: '' } })
    expect(res.status).toBe(400)
  })

  it('rate limits repeated attempts', async () => {
    const app = createTestApp({ rateLimits: { auth: { windowMs: 60_000, limit: 2 }, scores: { windowMs: 60_000, limit: 100 }, reads: { windowMs: 60_000, limit: 100 } } })
    const attempt = () => request(app).post('/api/auth/login').send({ login: 'someone', password: 'guess' })
    await attempt()
    await attempt()
    const third = await attempt()
    expect(third.status).toBe(429)
    expect(third.body.error).toBe('rate_limited')
  })
})

describe('player profile', () => {
  it('requires a valid token', async () => {
    const app = createTestApp()
    expect((await request(app).get('/api/players/me')).status).toBe(401)
    const tampered = await request(app).get('/api/players/me').set(bearer('not.a.token'))
    expect(tampered.status).toBe(401)
    expect(tampered.body.error).toBe('invalid_token')
  })

  it('returns the signed-in player', async () => {
    const app = createTestApp()
    const { token, user } = await register(app)
    const res = await request(app).get('/api/players/me').set(bearer(token))
    expect(res.status).toBe(200)
    expect(res.body.user.username).toBe(user.username)
    expect(res.body.player.totalGames).toBe(0)
    expect(res.body.rank).toBeNull()
  })
})

describe('racer selection', () => {
  it('requires a valid token', async () => {
    const res = await request(createTestApp()).patch('/api/players/me').send({ selectedCar: 'coupe' })
    expect(res.status).toBe(401)
  })

  it('starts on the default racer and saves a new choice', async () => {
    const app = createTestApp()
    const { token, player } = await register(app)
    expect(player.selectedCar).toBe('classic')

    const res = await request(app).patch('/api/players/me').set(bearer(token)).send({ selectedCar: 'veteran' })
    expect(res.status).toBe(200)
    expect(res.body.player.selectedCar).toBe('veteran')

    const me = await request(app).get('/api/players/me').set(bearer(token))
    expect(me.body.player.selectedCar).toBe('veteran')
  })

  it('rejects unknown racers, other fields and operator injection', async () => {
    const app = createTestApp()
    const { token } = await register(app)
    for (const body of [
      { selectedCar: 'mystery' },
      { selectedCar: 'coupe', bestScore: 999999 },
      { selectedCar: { $ne: '' } },
      {},
    ]) {
      const res = await request(app).patch('/api/players/me').set(bearer(token)).send(body)
      expect(res.status).toBe(400)
      expect(res.body.error).toBe('validation_error')
    }
    const me = await request(app).get('/api/players/me').set(bearer(token))
    expect(me.body.player).toMatchObject({ selectedCar: 'classic', bestScore: 0 })
  })

  it('allows PATCH from the frontend origin', async () => {
    const res = await request(createTestApp())
      .options('/api/players/me')
      .set('Origin', TEST_ORIGIN)
      .set('Access-Control-Request-Method', 'PATCH')
    expect(res.headers['access-control-allow-methods']).toContain('PATCH')
  })
})

describe('score submission', () => {
  it('requires an account', async () => {
    const res = await request(createTestApp()).post('/api/scores').send(plausibleRun())
    expect(res.status).toBe(401)
  })

  it('accepts a plausible run and updates the player', async () => {
    const app = createTestApp()
    const { token } = await register(app)
    const res = await request(app).post('/api/scores').set(bearer(token)).send(plausibleRun(800, 5))
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ isPersonalBest: true, rank: 1, player: { totalGames: 1, totalDistance: 800, bestScore: 850 } })

    // A lower score counts as a game but keeps the best.
    const second = await request(app).post('/api/scores').set(bearer(token)).send(plausibleRun(300, 1))
    expect(second.body).toMatchObject({ isPersonalBest: false, player: { totalGames: 2, totalDistance: 1100, bestScore: 850 } })
  })

  it('rejects runs that break the game rules', async () => {
    const app = createTestApp()
    const { token } = await register(app)
    const genuine = plausibleRun(1000, 4)
    for (const tampered of [
      { ...genuine, score: genuine.score + 1500 }, // more than x2 per meter
      { ...genuine, carsPassed: 900, score: 1000 + 9000 }, // far too many cars
      { ...genuine, duration: genuine.duration / 3 }, // impossibly fast
      { ...genuine, duration: genuine.duration * 3 }, // impossibly slow
    ]) {
      const res = await request(app).post('/api/scores').set(bearer(token)).send(tampered)
      expect(res.status).toBe(422)
      expect(res.body.error).toBe('implausible_score')
    }
  })

  it('rejects malformed runs', async () => {
    const app = createTestApp()
    const { token } = await register(app)
    for (const body of [
      { ...plausibleRun(), score: -1 },
      { ...plausibleRun(), distance: 1.5 },
      { ...plausibleRun(), gameMode: 'cheat' },
      { ...plausibleRun(), extra: 1 },
      { score: 10 },
    ]) {
      const res = await request(app).post('/api/scores').set(bearer(token)).send(body)
      expect(res.status).toBe(400)
    }
  })
})

describe('leaderboard', () => {
  it('lists each player once with their best score, highest first', async () => {
    const app = createTestApp()
    const a = await register(app, newUser({ username: 'Alpha' }))
    const b = await register(app, newUser({ username: 'Bravo' }))
    await request(app).post('/api/scores').set(bearer(a.token)).send(plausibleRun(400, 2))
    await request(app).post('/api/scores').set(bearer(a.token)).send(plausibleRun(900, 6))
    await request(app).post('/api/scores').set(bearer(b.token)).send(plausibleRun(600, 3))

    const res = await request(app).get('/api/leaderboard')
    expect(res.status).toBe(200)
    expect(res.body.entries.map((e) => [e.rank, e.username, e.score])).toEqual([
      [1, 'Alpha', 960],
      [2, 'Bravo', 630],
    ])
    expect(res.body.me).toBeNull()
  })

  it("marks the signed-in player's entry and rank", async () => {
    const app = createTestApp()
    const a = await register(app)
    const b = await register(app)
    await request(app).post('/api/scores').set(bearer(a.token)).send(plausibleRun(900, 6))
    await request(app).post('/api/scores').set(bearer(b.token)).send(plausibleRun(200, 1))

    const res = await request(app).get('/api/leaderboard').set(bearer(b.token))
    expect(res.body.entries.find((e) => e.isMe).username).toBe(b.user.username)
    expect(res.body.me).toEqual({ bestScore: 210, rank: 2 })
  })

  it('respects and validates the limit', async () => {
    const app = createTestApp()
    for (let i = 0; i < 3; i++) {
      const { token } = await register(app)
      await request(app).post('/api/scores').set(bearer(token)).send(plausibleRun(100 + i * 100, 0))
    }
    expect((await request(app).get('/api/leaderboard?limit=2')).body.entries).toHaveLength(2)
    expect((await request(app).get('/api/leaderboard?limit=500')).status).toBe(400)
    expect((await request(app).get('/api/leaderboard?mode=other')).status).toBe(400)
  })

  it('still works for guests with an expired or bad token', async () => {
    const res = await request(createTestApp()).get('/api/leaderboard').set(bearer('garbage'))
    expect(res.status).toBe(200)
  })
})
