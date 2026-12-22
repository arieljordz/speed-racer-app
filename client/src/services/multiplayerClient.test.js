import { afterEach, describe, expect, it, vi } from 'vitest'
import { CLOCK_RESYNC_MS, MultiplayerClient, clockSample } from './multiplayerClient.js'

/** A socket.io stand-in whose server clock runs `serverAhead` ms ahead of Date.now(). */
class FakeSocket {
  constructor(serverAhead) {
    this.serverAhead = serverAhead
    this.connected = true
    this.handlers = new Map()
    this.io = { on() {} }
    this.syncs = 0
  }
  on(event, handler) {
    if (!this.handlers.has(event)) this.handlers.set(event, [])
    this.handlers.get(event).push(handler)
  }
  timeout() {
    return this
  }
  emit(event, ack) {
    if (event !== 'time_sync') return
    this.syncs++
    ack(null, { serverNow: Date.now() + this.serverAhead })
  }
  disconnect() {
    this.connected = false
  }
  fire(event, data) {
    for (const handler of this.handlers.get(event) ?? []) handler(data)
  }
}

let client = null

async function connectedClient(serverAhead = 0) {
  const socket = new FakeSocket(serverAhead)
  client = new MultiplayerClient({
    url: 'http://test',
    identity: { token: 'a'.repeat(24) },
    racerId: 'nova',
    loadIo: async () => () => socket,
  })
  await client.connect()
  socket.fire('connect')
  await client.clockSync
  return { client, socket }
}

afterEach(() => {
  client?.disconnect()
  client = null
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('server clock', () => {
  it('splits the round trip evenly and anchors the offset to the wall clock', () => {
    const sample = clockSample({ sent: 1000, received: 1100, receivedWall: 50_000, serverNow: 74_000 })
    expect(sample.rtt).toBe(100)
    // Server time at receipt is 74000 + 50 (half the round trip).
    expect(sample.offset).toBe(74_050 - 50_000)
  })

  it('matches the server even when the device clock is far off', async () => {
    const { client } = await connectedClient(24_000)
    expect(Math.abs(client.serverNow() - (Date.now() + 24_000))).toBeLessThan(50)
  })

  it('keeps counting while the monotonic clock is paused (phone asleep)', async () => {
    let wall = 1_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => wall)
    // performance.now() stands still, as it does on many phones while asleep.
    vi.spyOn(performance, 'now').mockReturnValue(5_000)
    const { client } = await connectedClient(0)
    const before = client.serverNow()
    wall += 24_000
    expect(client.serverNow() - before).toBe(24_000)
  })

  it('re-measures the clock when a countdown starts', async () => {
    const { client, socket } = await connectedClient()
    const afterConnect = socket.syncs
    socket.fire('race_countdown', {})
    await client.clockSync
    expect(socket.syncs).toBeGreaterThan(afterConnect)

    const afterRace = socket.syncs
    socket.fire('matchmaking_found', {})
    await client.clockSync
    expect(socket.syncs).toBeGreaterThan(afterRace)
  })

  it('leaves the last player to join enough of the rate limit to accept', async () => {
    const { client, socket } = await connectedClient()
    await client.clockSync
    socket.fire('matchmaking_found', { deadline: 1000 })
    await client.clockSync
    // The server allows 12 actions at once; searching and accepting are two.
    expect(socket.syncs + 2).toBeLessThan(12)
  })

  it('measures once per accept phase, not on every accept', async () => {
    const { client, socket } = await connectedClient()
    socket.fire('matchmaking_found', { deadline: 1000, accepted: 0 })
    await client.clockSync
    const afterFirst = socket.syncs
    // Three more players accept: the same phase, announced again.
    for (let accepted = 1; accepted <= 3; accepted++) {
      socket.fire('matchmaking_found', { deadline: 1000, accepted })
      await client.clockSync
    }
    expect(socket.syncs).toBe(afterFirst)
    socket.fire('matchmaking_found', { deadline: 2000, accepted: 0 })
    await client.clockSync
    expect(socket.syncs).toBeGreaterThan(afterFirst)
  })

  it('re-measures when the page becomes visible again', async () => {
    const doc = new EventTarget()
    doc.visibilityState = 'visible'
    vi.stubGlobal('document', doc)
    const { client, socket } = await connectedClient()
    const before = socket.syncs
    doc.dispatchEvent(new Event('visibilitychange'))
    await client.clockSync
    expect(socket.syncs).toBeGreaterThan(before)
  })

  it('re-measures periodically and stops after disconnect', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const { client, socket } = await connectedClient()
    const before = socket.syncs
    vi.advanceTimersByTime(CLOCK_RESYNC_MS)
    await client.clockSync
    expect(socket.syncs).toBeGreaterThan(before)

    client.disconnect()
    const afterDisconnect = socket.syncs
    vi.advanceTimersByTime(CLOCK_RESYNC_MS * 3)
    expect(socket.syncs).toBe(afterDisconnect)
  })

  it('never runs two measurements at once', async () => {
    const { client } = await connectedClient()
    const first = client.syncClock()
    expect(client.syncClock()).toBe(first)
    await first
  })
})
