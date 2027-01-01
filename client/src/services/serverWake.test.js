import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApi } from './api.js'
import { MAX_RETRIES, WAKE_STATUS, createServerWake } from './serverWake.js'

const DATA = { entries: [] }

function reply(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      if (body === undefined) throw new SyntaxError('Unexpected token <')
      return body
    },
  }
}
const ok = () => reply(200, DATA)
const htmlPage = (status) => reply(status)
const networkError = () => {
  throw new TypeError('Failed to fetch')
}
/** Like fetch: answers after ms, or rejects when cancelled. */
const after = (ms, answer) => (_url, { signal }) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => new Promise((done) => done(answer())).then(resolve, reject), ms)
    signal.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })

/** An API whose fetch gives these answers in order, repeating the last one. */
function setup(...answers) {
  const browser = new EventTarget()
  const connection = { online: true }
  const wake = createServerWake({ target: browser, isOnline: () => connection.online })
  const shown = []
  wake.subscribe(() => shown.push(wake.getStatus()))
  const fetchImpl = vi.fn(async (...args) => {
    const answer = answers.length > 1 ? answers.shift() : answers[0]
    return answer(...args)
  })
  const setOnline = (online) => {
    connection.online = online
    browser.dispatchEvent(new Event(online ? 'online' : 'offline'))
  }
  return { wake, shown, fetchImpl, setOnline, answers, api: createApi({ baseUrl: '/', fetchImpl, watch: wake.watch }) }
}

const wait = (ms) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  // Every finished request must have cleared its timers.
  expect(vi.getTimerCount()).toBe(0)
  vi.useRealTimers()
})

describe('server wake-up', () => {
  it('shows nothing for a fast answer', async () => {
    const { api, shown } = setup(after(3900, ok))
    const result = api.leaderboard()
    await wait(3900)
    expect(await result).toEqual(DATA)
    await wait(10_000)
    expect(shown).toEqual([])
  })

  it('says the server is waking up after 4 seconds, until the data arrives', async () => {
    const { api, wake, shown, fetchImpl } = setup(after(60_000, ok))
    const result = api.leaderboard()
    await wait(3999)
    expect(wake.getStatus()).toBeNull()
    await wait(1)
    expect(wake.getStatus()).toBe(WAKE_STATUS.slow)
    await wait(56_000)
    expect(await result).toEqual(DATA)
    expect(shown).toEqual([WAKE_STATUS.slow, null])
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['a network error', networkError],
    ['a 502', () => reply(502, {})],
    ['a 503', () => reply(503, { status: 'unavailable' })],
    ['a 504', () => htmlPage(504)],
    ['a hosting page with status 200', () => htmlPage(200)],
    ['a hosting page with status 500', () => htmlPage(500)],
  ])('recovers by itself from %s', async (_name, failure) => {
    const { api, wake, shown } = setup(failure, ok)
    const result = api.leaderboard()
    await wait(0)
    expect(wake.getStatus()).toBe(WAKE_STATUS.retrying)
    await wait(1000)
    expect(await result).toEqual(DATA)
    expect(shown).toEqual([WAKE_STATUS.retrying, null])
  })

  it.each([400, 401, 403, 404, 429, 500])('passes on a %i from the API at once', async (status) => {
    const { api, shown, fetchImpl } = setup(() => reply(status, { error: 'nope', message: 'No' }))
    await expect(api.me('tok')).rejects.toMatchObject({ status, code: 'nope' })
    await wait(60_000)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(shown).toEqual([])
  })

  it('clears the message when a retry gets a normal API error', async () => {
    const { api, wake } = setup(networkError, () => reply(401, { error: 'unauthorized' }))
    const result = api.me('tok').catch((error) => error)
    await wait(1000)
    expect(await result).toMatchObject({ status: 401 })
    expect(wake.getStatus()).toBeNull()
  })

  it('retries after 1, 2, 4, then 8 seconds, stops after 12, and can start again', async () => {
    const { api, wake, fetchImpl, answers } = setup(networkError)
    const times = []
    const start = Date.now()
    fetchImpl.mockImplementation(async () => {
      times.push((Date.now() - start) / 1000)
      return answers[0]()
    })
    const result = api.leaderboard()
    await wait(10 * 60_000)
    expect(times).toEqual([0, 1, 3, 7, 15, 23, 31, 39, 47, 55, 63, 71, 79])
    expect(times).toHaveLength(1 + MAX_RETRIES)
    expect(wake.getStatus()).toBe(WAKE_STATUS.failed)

    // "Try again" shows that it is trying, with all retries available.
    wake.retry()
    await wait(0)
    expect(wake.getStatus()).toBe(WAKE_STATUS.retrying)
    await wait(3000)
    expect(times).toHaveLength(1 + MAX_RETRIES + 3)
    answers[0] = ok
    await wait(4000)
    expect(await result).toEqual(DATA)
    expect(wake.getStatus()).toBeNull()
  })

  it('puts the offline message first, and continues when connected', async () => {
    const { api, wake, setOnline, fetchImpl } = setup(after(5000, networkError), networkError, ok)
    const result = api.leaderboard()
    await wait(4000)
    expect(wake.getStatus()).toBe(WAKE_STATUS.slow)
    setOnline(false)
    expect(wake.getStatus()).toBe(WAKE_STATUS.offline)
    await wait(5 * 60_000)
    expect(wake.getStatus()).toBe(WAKE_STATUS.offline)
    // Being offline uses up no retries.
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    setOnline(true)
    await wait(0)
    expect(wake.getStatus()).toBe(WAKE_STATUS.retrying)
    await wait(1000)
    expect(await result).toEqual(DATA)
    expect(wake.getStatus()).toBeNull()
  })

  it('does not mention being offline when no request is waiting', async () => {
    const { api, setOnline, shown } = setup(ok)
    await api.leaderboard()
    setOnline(false)
    expect(shown).toEqual([])
  })

  it('keeps one message until every request is answered', async () => {
    const { api, wake, shown } = setup(after(5000, ok), after(9000, ok))
    const results = [api.warmUp(), api.leaderboard()]
    await wait(5000)
    expect(await results[0]).toBe(true)
    expect(wake.getStatus()).toBe(WAKE_STATUS.slow)
    await wait(4000)
    await results[1]
    expect(shown).toEqual([WAKE_STATUS.slow, null])
  })

  it('retries waiting requests at once when another gets an answer', async () => {
    const { api, wake, fetchImpl } = setup(networkError, after(100, ok), ok)
    const results = [api.leaderboard(), api.warmUp()]
    await wait(100)
    await Promise.all(results)
    expect(fetchImpl).toHaveBeenCalledTimes(3)
    expect(wake.getStatus()).toBeNull()
  })

  it.each([
    ['while waiting for an answer', after(60_000, ok), 5000],
    ['between retries', networkError, 1500],
    ['after the last retry', networkError, 10 * 60_000],
  ])('stops when the app cancels %s', async (_name, answer, ms) => {
    const { api, wake, fetchImpl } = setup(answer)
    const controller = new AbortController()
    const result = api.leaderboard({ signal: controller.signal }).catch((error) => error)
    await wait(ms)
    expect(wake.getStatus()).not.toBeNull()
    const calls = fetchImpl.mock.calls.length
    controller.abort()
    expect(await result).toBeInstanceOf(Error)
    expect(wake.getStatus()).toBeNull()
    await wait(60_000)
    expect(fetchImpl).toHaveBeenCalledTimes(calls)
  })

  it('never repeats a request that changes data', async () => {
    const { api, shown, fetchImpl } = setup(networkError)
    const requests = [api.login('a', 'b'), api.register({}), api.submitScore({}, 'tok'), api.updatePlayer({}, 'tok')]
    await Promise.allSettled(requests)
    await wait(60_000)
    expect(fetchImpl).toHaveBeenCalledTimes(4)
    expect(shown).toEqual([])
  })

  it('waits longer than the server needs to wake up', async () => {
    const { api } = setup(after(90_000, ok))
    const result = api.login('a', 'b')
    await wait(90_000)
    expect(await result).toEqual(DATA)
  })
})
