// Keeps GET requests going while a sleeping server starts. Free hosting
// stops the server after a quiet time, and starting it again can take about
// a minute. Requests passed to watch() are retried until the server answers,
// and one shared status says what to tell the player (see ServerNotice.jsx).

export const WAKE_STATUS = {
  slow: 'slow',
  retrying: 'retrying',
  offline: 'offline',
  failed: 'failed',
}

// An answer faster than this shows no message.
export const SLOW_AFTER_MS = 4000
// Waits before each retry; the last one repeats.
export const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000]
export const MAX_RETRIES = 12

/**
 * @param {{ target?: EventTarget, isOnline?: () => boolean }} options
 *   target gets the browser's online and offline events
 */
export function createServerWake({ target = globalThis, isOnline = () => globalThis.navigator?.onLine !== false } = {}) {
  // One entry per unanswered request: { status, resume }. status is null
  // until there is something to tell; resume ends its current pause.
  const entries = new Set()
  const listeners = new Set()
  let status = null

  function currentStatus() {
    const all = [...entries].map((entry) => entry.status).filter(Boolean)
    if (all.length === 0) return null
    if (!isOnline()) return WAKE_STATUS.offline
    // "Failed" only when no request is still trying.
    return [WAKE_STATUS.retrying, WAKE_STATUS.slow].find((s) => all.includes(s)) ?? WAKE_STATUS.failed
  }

  function update() {
    const next = currentStatus()
    if (next === status) return
    status = next
    listeners.forEach((listener) => listener())
  }

  function setStatus(entry, value) {
    entry.status = value
    update()
  }

  const resumeAll = () => entries.forEach((entry) => entry.resume?.())

  /** Waits for ms (without ms: until resumed). Resuming or cancelling ends it early. */
  function pause(entry, signal, ms) {
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer)
        signal?.removeEventListener('abort', done)
        entry.resume = null
        resolve()
      }
      const timer = ms === undefined ? undefined : setTimeout(done, ms)
      signal?.addEventListener('abort', done)
      entry.resume = done
    })
  }

  /**
   * Runs attempt until the server answers, and passes on its result or error.
   * It stays pending after the last retry, so "Try again" can still deliver
   * the data to whoever asked for it.
   *
   * @template T
   * @param {() => Promise<T>} attempt must be safe to repeat; rejects with an
   *   error whose isUnreachable is true when the server did not answer
   * @param {{ signal?: AbortSignal }} options cancels the request and its retries
   * @returns {Promise<T>}
   */
  async function watch(attempt, { signal } = {}) {
    const entry = { status: null, resume: null }
    entries.add(entry)
    let retries = 0
    try {
      for (;;) {
        signal?.throwIfAborted()
        const slowTimer = setTimeout(() => setStatus(entry, WAKE_STATUS.slow), SLOW_AFTER_MS)
        try {
          return await attempt()
        } catch (error) {
          if (signal?.aborted || !error?.isUnreachable) throw error
        } finally {
          clearTimeout(slowTimer)
        }

        if (!isOnline()) {
          // Retrying is pointless until the connection is back.
          setStatus(entry, WAKE_STATUS.retrying)
          await pause(entry, signal)
        } else if (retries < MAX_RETRIES) {
          setStatus(entry, WAKE_STATUS.retrying)
          await pause(entry, signal, RETRY_DELAYS_MS[Math.min(retries, RETRY_DELAYS_MS.length - 1)])
          retries++
        } else {
          setStatus(entry, WAKE_STATUS.failed)
          await pause(entry, signal)
          retries = 0
          setStatus(entry, WAKE_STATUS.retrying)
        }
      }
    } finally {
      entries.delete(entry)
      // The server answered this request, so the others need not wait longer.
      if (!signal?.aborted) resumeAll()
      update()
    }
  }

  target.addEventListener?.('online', () => {
    resumeAll()
    update()
  })
  target.addEventListener?.('offline', update)

  return {
    watch,
    /** Starts over after the last retry failed. */
    retry: resumeAll,
    /** One of WAKE_STATUS, or null when there is nothing to tell. */
    getStatus: () => status,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export const serverWake = createServerWake()
