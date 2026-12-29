import { describe, expect, it, vi } from 'vitest'
import { ApiError, createApi } from './api.js'
import { PENDING_KEY, SYNC_STATUS, flushPending, loadPending, submitRun } from './scoreSync.js'
import { SESSION_KEY, clearSession, loadSession, saveSession } from './session.js'

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    data,
  }
}

function jsonResponse(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

const session = { token: 'tok', user: { id: 'u1', username: 'Ace' } }
const run = { score: 530, distance: 500, carsPassed: 3, duration: 26.4, gameMode: 'classic' }

describe('api client', () => {
  it('is disabled without a base URL', async () => {
    const api = createApi({ baseUrl: '' })
    expect(api.isConfigured).toBe(false)
    await expect(api.leaderboard()).rejects.toMatchObject({ code: 'not_configured' })
  })

  it('calls a relative path when the API is on the same address', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, { entries: [] }))
    const api = createApi({ baseUrl: '/', fetchImpl })
    expect(api.isConfigured).toBe(true)
    await api.leaderboard()
    expect(fetchImpl.mock.calls[0][0]).toBe('/api/leaderboard?limit=10')
  })

  it('sends JSON and the bearer token', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(201, { rank: 1 }))
    const api = createApi({ baseUrl: 'https://api.example/', fetchImpl })
    await api.submitScore(run, 'tok')
    const [url, init] = fetchImpl.mock.calls[0]
    expect(url).toBe('https://api.example/api/scores')
    expect(init.method).toBe('POST')
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/json', Authorization: 'Bearer tok' })
    expect(JSON.parse(init.body)).toEqual(run)
  })

  it('turns server errors into ApiErrors with the server message', async () => {
    const api = createApi({
      baseUrl: 'https://api.example',
      fetchImpl: async () => jsonResponse(409, { error: 'conflict', message: 'That username is already taken' }),
    })
    const error = await api.register({}).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 409, code: 'conflict', message: 'That username is already taken' })
    expect(error.isTemporary).toBe(false)
  })

  it('reports network failures as temporary', async () => {
    const api = createApi({
      baseUrl: 'https://api.example',
      fetchImpl: async () => {
        throw new TypeError('Failed to fetch')
      },
    })
    const error = await api.leaderboard().catch((e) => e)
    expect(error.status).toBe(0)
    expect(error.isTemporary).toBe(true)
    expect(error.message).toMatch(/reach the server/)
  })
})

describe('session storage', () => {
  it('round-trips and clears a session', () => {
    const storage = memoryStorage()
    saveSession(session, storage)
    expect(loadSession(storage)).toEqual(session)
    clearSession(storage)
    expect(loadSession(storage)).toBeNull()
  })

  it('ignores corrupt or incomplete data', () => {
    expect(loadSession(memoryStorage({ [SESSION_KEY]: '{not json' }))).toBeNull()
    expect(loadSession(memoryStorage({ [SESSION_KEY]: JSON.stringify({ token: 'x' }) }))).toBeNull()
    expect(loadSession(null)).toBeNull()
  })
})

describe('score sync', () => {
  const apiWith = (submitScore) => ({ submitScore: vi.fn(submitScore) })

  it('posts a run and reports the rank', async () => {
    const storage = memoryStorage()
    const api = apiWith(async () => ({ rank: 4, isPersonalBest: true }))
    const result = await submitRun({ ...run, extra: 'dropped' }, { api, session, storage })
    expect(result).toMatchObject({ status: SYNC_STATUS.posted, rank: 4 })
    expect(api.submitScore).toHaveBeenCalledWith(run, 'tok')
    expect(loadPending(storage)).toEqual([])
  })

  it('queues a run when the server cannot be reached', async () => {
    const storage = memoryStorage()
    const api = apiWith(async () => {
      throw new ApiError('offline')
    })
    const result = await submitRun(run, { api, session, storage })
    expect(result.status).toBe(SYNC_STATUS.queued)
    expect(loadPending(storage)).toEqual([{ userId: 'u1', run }])
  })

  it('does not queue a run the server rejects', async () => {
    const storage = memoryStorage()
    const api = apiWith(async () => {
      throw new ApiError('Score rejected', { status: 422, code: 'implausible_score' })
    })
    const result = await submitRun(run, { api, session, storage })
    expect(result).toMatchObject({ status: SYNC_STATUS.rejected, message: 'Score rejected' })
    expect(loadPending(storage)).toEqual([])
  })

  it("flushes only the signed-in account's runs and keeps others", async () => {
    const other = { userId: 'u2', run: { ...run, score: 510, carsPassed: 1 } }
    const storage = memoryStorage({
      [PENDING_KEY]: JSON.stringify([{ userId: 'u1', run }, other, { userId: 'u1', run: { ...run, score: 520, carsPassed: 2 } }]),
    })
    const api = apiWith(async () => ({}))
    expect(await flushPending({ api, session, storage })).toBe(2)
    expect(api.submitScore).toHaveBeenCalledTimes(2)
    expect(loadPending(storage)).toEqual([other])
  })

  it('stops at a temporary failure and keeps the rest in order', async () => {
    const first = { userId: 'u1', run }
    const second = { userId: 'u1', run: { ...run, score: 520, carsPassed: 2 } }
    const storage = memoryStorage({ [PENDING_KEY]: JSON.stringify([first, second]) })
    const api = apiWith(async () => {
      throw new ApiError('offline')
    })
    expect(await flushPending({ api, session, storage })).toBe(0)
    expect(api.submitScore).toHaveBeenCalledTimes(1)
    expect(loadPending(storage)).toEqual([first, second])
  })

  it('drops runs the server rejects while flushing', async () => {
    const storage = memoryStorage({ [PENDING_KEY]: JSON.stringify([{ userId: 'u1', run }]) })
    const api = apiWith(async () => {
      throw new ApiError('bad', { status: 422 })
    })
    await flushPending({ api, session, storage })
    expect(storage.data.has(PENDING_KEY)).toBe(false)
  })

  it('ignores invalid queued data', () => {
    expect(loadPending(memoryStorage({ [PENDING_KEY]: 'nope' }))).toEqual([])
    expect(loadPending(memoryStorage({ [PENDING_KEY]: JSON.stringify([{ userId: 'u1', run: { score: -5 } }, 7]) }))).toEqual([])
  })
})

describe('api warm-up', () => {
  it('pings the health endpoint and never throws', async () => {
    const ok = createApi({ baseUrl: 'https://api.example', fetchImpl: async () => jsonResponse(200, { status: 'ok' }) })
    expect(await ok.warmUp()).toBe(true)
    const down = createApi({
      baseUrl: 'https://api.example',
      fetchImpl: async () => {
        throw new TypeError('Failed to fetch')
      },
    })
    expect(await down.warmUp()).toBe(false)
    expect(await createApi({ baseUrl: '' }).warmUp()).toBe(false)
  })
})
