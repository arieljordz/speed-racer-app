// Connection to the multiplayer server (Socket.IO on the API's origin).
// socket.io-client is loaded only when multiplayer is opened, so Classic
// mode and offline play never download or need it.
//
// Identity: a random secret player token, kept per tab in session storage
// (it survives reloads and tab restores, and two tabs are two players).
// The server maps it to a public player id; it is what lets a player who
// drops out (tunnel, app switch) return to the same room and race. The
// display name is kept in local storage, shared by all tabs.

export const MP_STORAGE_KEY = 'retro-racing:mp:v1'
export const MP_TOKEN_KEY = 'retro-racing:mp-token:v1'

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,64}$/
const NAME_PATTERN = /^[\p{L}\p{N} _.-]{2,16}$/u

function browserStorage(kind) {
  try {
    return typeof window !== 'undefined' ? window[kind] : null
  } catch {
    // Some browsers throw on access when storage is disabled.
    return null
  }
}

const defaultStores = () => ({ local: browserStorage('localStorage'), session: browserStorage('sessionStorage') })

function read(storage, key) {
  try {
    return storage?.getItem(key) ?? null
  } catch {
    return null
  }
}

function write(storage, key, value) {
  try {
    storage?.setItem(key, value)
  } catch {
    // Storage blocked: the value lasts until the page closes.
  }
}

function randomToken() {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** This tab's multiplayer identity, creating a token if missing or invalid. */
export function loadIdentity(stores = defaultStores()) {
  const token = read(stores.session, MP_TOKEN_KEY)
  let data = null
  try {
    data = JSON.parse(read(stores.local, MP_STORAGE_KEY) ?? 'null')
  } catch {
    data = null
  }
  const identity = {
    token: typeof token === 'string' && TOKEN_PATTERN.test(token) ? token : randomToken(),
    name: typeof data?.name === 'string' && isValidName(data.name) ? data.name.trim() : '',
  }
  saveIdentity(identity, stores)
  return identity
}

export function saveIdentity(identity, stores = defaultStores()) {
  write(stores.session, MP_TOKEN_KEY, identity.token)
  write(stores.local, MP_STORAGE_KEY, JSON.stringify({ name: identity.name }))
}

export function isValidName(name) {
  return typeof name === 'string' && NAME_PATTERN.test(name.trim())
}

// Every server-to-client event the UI listens to.
export const SERVER_EVENTS = [
  'session',
  'room_created',
  'room_joined',
  'room_updated',
  'player_joined',
  'player_left',
  'player_ready_updated',
  'kicked',
  'race_countdown',
  'race_started',
  'player_state_updated',
  'player_state_sync',
  'leaderboard_updated',
  'player_finished',
  'race_finished',
  'matchmaking_found',
  'matchmaking_resumed',
  'matchmaking_timeout',
  'error_message',
]

const ACK_TIMEOUT_MS = 8000

// How often the server clock is re-measured while connected. Phones can
// sleep without the socket noticing, so the clock must not depend on a
// single measurement taken at connect.
export const CLOCK_RESYNC_MS = 15_000

// Events that start a countdown: re-measure the clock right away so every
// device counts down from the same server time.
// Value: how many round trips. A found match takes few: the last player to
// join has only just connected and searched, and must have enough of the
// server's rate limit left to accept at once.
const RESYNC_EVENTS = { race_countdown: 5, matchmaking_found: 2 }

/**
 * One time_sync round trip. Round-trip time comes from the monotonic
 * clock; the offset is relative to the wall clock (Date.now), which keeps
 * running while a phone sleeps. performance.now() does not on many phones,
 * so an offset based on it falls behind by however long the device slept.
 */
export function clockSample({ sent, received, receivedWall, serverNow }) {
  const rtt = received - sent
  return { rtt, offset: serverNow + rtt / 2 - receivedWall }
}

/**
 * A thin wrapper over the socket: request/response calls with timeouts,
 * a shared server clock, and event subscription.
 */
export class MultiplayerClient {
  constructor({ url, identity, authToken, racerId, loadIo = () => import('socket.io-client').then((m) => m.io) }) {
    this.url = url
    this.identity = identity
    this.authToken = authToken
    this.racerId = racerId
    this.loadIo = loadIo
    this.socket = null
    this.generation = 0
    this.listeners = new Map()
    // serverTime = Date.now() + clockOffset. Until the first sync, assume
    // the clocks agree (the server also counts epoch milliseconds).
    this.clockOffset = 0
    this.rtt = 0
    this.clockSync = null
    this.resyncTimer = null
    this.onVisibilityChange = () => {
      if (document.visibilityState === 'visible') this.syncClock()
    }
  }

  async connect() {
    // A disconnect() while socket.io-client is still loading cancels this.
    const generation = ++this.generation
    const io = await this.loadIo()
    if (generation !== this.generation) return
    const auth = { playerToken: this.identity.token, racerId: this.racerId }
    if (this.identity.name) auth.name = this.identity.name
    if (this.authToken) auth.authToken = this.authToken
    const socket = io(this.url, {
      auth,
      // Polling first works through strict proxies; it upgrades to WebSocket.
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 500,
      reconnectionDelayMax: 4000,
      timeout: 15_000,
    })
    this.socket = socket
    // Only the current socket may update the UI.
    for (const event of [...SERVER_EVENTS, 'connect', 'disconnect', 'connect_error']) {
      socket.on(event, (data) => socket === this.socket && this.dispatch(event, data))
    }
    socket.io.on('reconnect_attempt', () => socket === this.socket && this.dispatch('reconnecting'))
    socket.on('connect', () => this.syncClock())
    let lastDeadline = null
    for (const [event, samples] of Object.entries(RESYNC_EVENTS)) {
      socket.on(event, (data) => {
        if (socket !== this.socket) return
        // matchmaking_found comes again on every accept. Measuring each time
        // would use up the server's rate limit, and refuse our own accept.
        if (data?.deadline !== undefined && data.deadline === lastDeadline) return
        lastDeadline = data?.deadline ?? null
        this.syncClock(samples)
      })
    }
    // Waking a phone or returning to the tab: the old offset may be stale.
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisibilityChange)
    clearInterval(this.resyncTimer)
    this.resyncTimer = setInterval(() => this.syncClock(), CLOCK_RESYNC_MS)
  }

  /** Saves a new display name; it is also sent when reconnecting. */
  rememberName(name) {
    this.identity = { ...this.identity, name }
    saveIdentity(this.identity)
  }

  disconnect() {
    this.generation++
    this.socket?.disconnect()
    this.socket = null
    clearInterval(this.resyncTimer)
    this.resyncTimer = null
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibilityChange)
  }

  get connected() {
    return Boolean(this.socket?.connected)
  }

  on(event, handler) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set())
    this.listeners.get(event).add(handler)
    return () => this.listeners.get(event)?.delete(handler)
  }

  dispatch(event, data) {
    for (const handler of this.listeners.get(event) ?? []) handler(data)
  }

  /** Sends an event and resolves with the server's { ok, ... } reply. */
  request(event, payload) {
    const socket = this.socket
    if (!socket?.connected) {
      return Promise.resolve({ ok: false, error: 'offline', message: 'Not connected to the server.' })
    }
    return new Promise((resolve) => {
      const args = payload === undefined ? [] : [payload]
      socket
        .timeout(ACK_TIMEOUT_MS)
        .emit(event, ...args, (err, reply) =>
          resolve(err ? { ok: false, error: 'timeout', message: 'The server did not answer. Try again.' } : reply),
        )
    })
  }

  /** Fire-and-forget (lane inputs). Socket.IO buffers these while reconnecting. */
  send(event, payload) {
    this.socket?.emit(event, payload)
  }

  /**
   * Estimates the server clock from a few round trips, keeping the one
   * with the shortest round trip (the least affected by network delay).
   */
  syncClock(samples = 5) {
    // One measurement at a time: overlapping ones would only waste the
    // server's rate limit.
    if (!this.clockSync) {
      this.clockSync = this.measureClock(samples).finally(() => {
        this.clockSync = null
      })
    }
    return this.clockSync
  }

  async measureClock(samples) {
    let best = null
    for (let i = 0; i < samples && this.socket?.connected; i++) {
      const socket = this.socket
      const sent = performance.now()
      const reply = await new Promise((resolve) =>
        socket.timeout(3000).emit('time_sync', (err, data) => resolve(err ? null : data)),
      )
      const received = performance.now()
      const receivedWall = Date.now()
      if (!reply || typeof reply.serverNow !== 'number') continue
      const sample = clockSample({ sent, received, receivedWall, serverNow: reply.serverNow })
      if (!best || sample.rtt < best.rtt) best = sample
    }
    if (best) {
      this.clockOffset = best.offset
      this.rtt = best.rtt
      this.dispatch('clock', best)
    }
  }

  /** Current server time in epoch milliseconds. */
  serverNow() {
    return Date.now() + this.clockOffset
  }
}
