// Client for the Speed Racer API. Online features are optional: when
// VITE_API_URL is not set, isConfigured is false and the game stays fully
// local. VITE_API_URL=/ means the API is on the same address as the game.
import { serverWake } from './serverWake.js'

export class ApiError extends Error {
  /**
   * @param {string} message user-facing message
   * @param {{ status?: number, code?: string, details?: unknown }} info
   *   status 0 means the server could not be reached.
   */
  constructor(message, { status = 0, code = 'network_error', details } = {}) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }

  /** True when retrying later might succeed (offline, timeout, server trouble). */
  get isTemporary() {
    return this.status === 0 || this.status === 429 || this.status >= 500
  }

  /** True when our server did not answer: no connection, or a reply from the hosting instead. */
  get isUnreachable() {
    return this.code === 'network_error' || this.code === 'bad_response' || [502, 503, 504].includes(this.status)
  }
}

// A sleeping free-tier server holds requests for about a minute while it
// starts, so this must stay well above that.
const DEFAULT_TIMEOUT_MS = 120_000

/**
 * @param {object} options
 * @param {(attempt: () => Promise<any>, options: { signal?: AbortSignal }) => Promise<any>} [options.watch]
 *   runs the GET requests, and may repeat them (see serverWake.js). Requests
 *   that change data never go through it, so they are sent only once.
 */
export function createApi({
  baseUrl = '',
  fetchImpl = (...args) => globalThis.fetch(...args),
  timeoutMs = DEFAULT_TIMEOUT_MS,
  watch = (attempt) => attempt(),
} = {}) {
  const isConfigured = Boolean(baseUrl)
  // '/' becomes '', so requests go to the relative path /api/...
  const base = baseUrl.replace(/\/+$/, '')

  async function request(path, { method = 'GET', body, token, signal } = {}) {
    if (!isConfigured) throw new ApiError('Online features are not set up.', { code: 'not_configured' })

    const controller = new AbortController()
    const cancel = () => controller.abort()
    const timer = setTimeout(cancel, timeoutMs)
    signal?.addEventListener('abort', cancel)
    let response
    try {
      response = await fetchImpl(base + path, {
        method,
        headers: {
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      })
    } catch {
      throw new ApiError("Can't reach the server. Check your connection and try again.")
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
    }

    const data = await response.json().catch(() => null)
    // Our API always answers in JSON, so this is a page from the hosting.
    if (data === null && !(response.status >= 400 && response.status < 500)) {
      throw new ApiError("Can't reach the server. Try again in a minute.", {
        status: response.ok ? 0 : response.status,
        code: 'bad_response',
      })
    }
    if (!response.ok) {
      throw new ApiError(data?.message ?? `The server returned an error (${response.status}).`, {
        status: response.status,
        code: data?.error ?? 'http_error',
        details: data?.details,
      })
    }
    return data
  }

  const get = (path, { token, signal } = {}) => watch(() => request(path, { token, signal }), { signal })

  return {
    isConfigured,
    /**
     * Wakes a sleeping server (free hosting tiers spin down when idle) so
     * it is ready by the time a run ends. Never throws.
     */
    warmUp: ({ signal } = {}) => get('/api/health', { signal }).then(() => true, () => false),
    register: (account) => request('/api/auth/register', { method: 'POST', body: account }),
    login: (login, password) => request('/api/auth/login', { method: 'POST', body: { login, password } }),
    me: (token, { signal } = {}) => get('/api/players/me', { token, signal }),
    updatePlayer: (changes, token) => request('/api/players/me', { method: 'PATCH', body: changes, token }),
    submitScore: (run, token) => request('/api/scores', { method: 'POST', body: run, token }),
    leaderboard: ({ token, limit = 10, signal } = {}) => get(`/api/leaderboard?limit=${limit}`, { token, signal }),
  }
}

export const api = createApi({ baseUrl: import.meta.env.VITE_API_URL ?? '', watch: serverWake.watch })
