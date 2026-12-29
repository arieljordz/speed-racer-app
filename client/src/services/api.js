// Client for the Speed Racer API. Online features are optional: when
// VITE_API_URL is not set, isConfigured is false and the game stays fully
// local. VITE_API_URL=/ means the API is on the same address as the game.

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
}

// A free-tier server may take a while to wake up, so allow a generous wait.
const DEFAULT_TIMEOUT_MS = 20_000

export function createApi({ baseUrl = '', fetchImpl = (...args) => globalThis.fetch(...args), timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const isConfigured = Boolean(baseUrl)
  // '/' becomes '', so requests go to the relative path /api/...
  const base = baseUrl.replace(/\/+$/, '')

  async function request(path, { method = 'GET', body, token } = {}) {
    if (!isConfigured) throw new ApiError('Online features are not set up.', { code: 'not_configured' })

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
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
    }

    const data = await response.json().catch(() => null)
    if (!response.ok) {
      throw new ApiError(data?.message ?? `The server returned an error (${response.status}).`, {
        status: response.status,
        code: data?.error ?? 'http_error',
        details: data?.details,
      })
    }
    return data
  }

  return {
    isConfigured,
    /**
     * Wakes a sleeping server (free hosting tiers spin down when idle) so
     * it is ready by the time a run ends. Never throws.
     */
    warmUp: () => request('/api/health').then(() => true, () => false),
    register: (account) => request('/api/auth/register', { method: 'POST', body: account }),
    login: (login, password) => request('/api/auth/login', { method: 'POST', body: { login, password } }),
    me: (token) => request('/api/players/me', { token }),
    updatePlayer: (changes, token) => request('/api/players/me', { method: 'PATCH', body: changes, token }),
    submitScore: (run, token) => request('/api/scores', { method: 'POST', body: run, token }),
    leaderboard: ({ token, limit = 10 } = {}) => request(`/api/leaderboard?limit=${limit}`, { token }),
  }
}

export const api = createApi({ baseUrl: import.meta.env.VITE_API_URL ?? '' })
