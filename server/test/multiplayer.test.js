import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { io as connectClient } from 'socket.io-client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MultiplayerServer } from '../src/realtime/MultiplayerServer.js'
import { testConfig } from './helpers.js'

let httpServer
let mp
let url
let clients = []
let saved = []

async function startMp(overrides = {}) {
  const base = testConfig()
  const config = {
    ...base,
    multiplayer: {
      ...base.multiplayer,
      countdownMs: 100,
      matchFillMs: 100,
      matchTimeoutMs: 300,
      reconnectGraceMs: 300,
      snapshotMs: 20,
      ...overrides,
    },
  }
  httpServer = createServer()
  mp = new MultiplayerServer(httpServer, config, {
    persist: async (data) => saved.push(data),
    logger: { error: () => {} },
  })
  await new Promise((resolve) => httpServer.listen(0, resolve))
  url = `http://localhost:${httpServer.address().port}`
}

beforeEach(async () => {
  saved = []
  await startMp()
})

afterEach(async () => {
  for (const c of clients) c.disconnect()
  clients = []
  await mp.close()
})

function connect({ token = randomBytes(12).toString('hex'), name = 'Tester', ...auth } = {}) {
  const socket = connectClient(url, { auth: { playerToken: token, name, ...auth }, transports: ['websocket'], reconnection: false })
  socket.token = token
  clients.push(socket)
  return new Promise((resolve, reject) => {
    socket.once('session', (data) => {
      socket.you = data.you
      resolve(socket)
    })
    socket.once('connect_error', reject)
  })
}

const call = (socket, event, payload) =>
  new Promise((resolve) => (payload === undefined ? socket.emit(event, resolve) : socket.emit(event, payload, resolve)))

const next = (socket, event, timeout = 2000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), timeout)
    socket.once(event, (data) => {
      clearTimeout(timer)
      resolve(data)
    })
  })

/** Waits for an event whose payload passes the check. */
const until = (socket, event, check, timeout = 2000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), timeout)
    const handler = (data) => {
      if (!check(data)) return
      clearTimeout(timer)
      socket.off(event, handler)
      resolve(data)
    }
    socket.on(event, handler)
  })

async function roomWith(count) {
  const host = await connect({ name: 'Host' })
  const created = await call(host, 'create_room', { racerId: 'coupe' })
  const guests = []
  for (let i = 0; i < count - 1; i++) {
    const guest = await connect({ name: `Guest ${i}` })
    expect((await call(guest, 'join_room', { code: created.room.code.toLowerCase() })).ok).toBe(true)
    guests.push(guest)
  }
  return { host, guests, code: created.room.code }
}

describe('connection', () => {
  it('rejects a missing or malformed player token', async () => {
    await expect(connect({ token: 'short' })).rejects.toThrow('invalid_player')
  })

  it('gives each player a public id that is not their token', async () => {
    const socket = await connect({ name: 'Zed' })
    expect(socket.you).toMatchObject({ name: 'Zed', isGuest: true })
    expect(socket.you.id).not.toBe(socket.token)
  })
})

describe('private rooms', () => {
  it('creates a room with a shareable code and the creator as host', async () => {
    const host = await connect()
    const res = await call(host, 'create_room', { racerId: 'veteran' })
    expect(res.ok).toBe(true)
    expect(res.room.code).toMatch(/^[A-Z2-9]{6}$/)
    expect(res.room.hostId).toBe(host.you.id)
    expect(res.room.players).toEqual([expect.objectContaining({ isHost: true, racerId: 'veteran', connected: true })])
  })

  it('validates room codes', async () => {
    const socket = await connect()
    expect(await call(socket, 'join_room', { code: 'ZZZZZZ' })).toMatchObject({ ok: false, error: 'room_not_found' })
    expect(await call(socket, 'join_room', { code: '<script>' })).toMatchObject({ ok: false, error: 'invalid_payload' })
  })

  it('shows joiners to everyone and refuses a player past the lane count', async () => {
    // One starting lane per racer: 3 lanes, so 3 players.
    const { host, code } = await roomWith(3)
    const update = next(host, 'room_updated')
    const fourth = await connect()
    expect(await call(fourth, 'join_room', { code })).toMatchObject({ ok: false, error: 'room_full' })
    const third = clients[2]
    await call(third, 'leave_room')
    expect((await update).room.players).toHaveLength(2)
  })

  it('lets only the host start, and only when everyone is ready', async () => {
    const { host, guests } = await roomWith(2)
    const [guest] = guests
    expect(await call(guest, 'start_race')).toMatchObject({ ok: false, error: 'not_host' })
    expect(await call(host, 'start_race')).toMatchObject({ ok: false, error: 'not_ready' })
    await call(guest, 'player_ready')
    const countdownA = next(host, 'race_countdown')
    const countdownB = next(guest, 'race_countdown')
    // A double click sends two starts: only one race begins.
    const [first, second] = await Promise.all([call(host, 'start_race'), call(host, 'start_race')])
    expect(first.ok).toBe(true)
    expect(second).toMatchObject({ ok: false, error: 'not_in_lobby' })
    const [a, b] = await Promise.all([countdownA, countdownB])
    expect(a.raceId).toBe(b.raceId)
    expect(a.seed).toBe(b.seed)
    expect(a.entrants).toHaveLength(2)
    // One lane each, in room order: the host on the left.
    expect(a.entrants.map((e) => e.lane)).toEqual([0, 1])
    expect(a.own.state.lane).toBe(0)
    expect(b.own.state.lane).toBe(1)
    await next(host, 'race_started')
  })

  it('refuses joins while racing', async () => {
    const { host, guests, code } = await roomWith(2)
    await call(guests[0], 'player_ready')
    await call(host, 'start_race')
    const late = await connect()
    expect(await call(late, 'join_room', { code })).toMatchObject({ ok: false, error: 'room_racing' })
  })

  it('lets the host remove a player, and passes hosting on when the host leaves', async () => {
    const { host, guests } = await roomWith(3)
    const kicked = next(guests[0], 'kicked')
    expect(await call(guests[1], 'kick_player', { playerId: guests[0].you.id })).toMatchObject({ error: 'not_host' })
    expect((await call(host, 'kick_player', { playerId: guests[0].you.id })).ok).toBe(true)
    await kicked
    const update = until(guests[1], 'room_updated', (d) => d.room.hostId !== host.you.id)
    await call(host, 'leave_room')
    expect((await update).room.hostId).toBe(guests[1].you.id)
  })

  it('updates car choice and ready state for everyone', async () => {
    const { host, guests } = await roomWith(2)
    const readyEvent = next(host, 'player_ready_updated')
    await call(guests[0], 'player_ready')
    expect(await readyEvent).toEqual({ playerId: guests[0].you.id, ready: true })
    const update = next(host, 'room_updated')
    await call(guests[0], 'select_car', { racerId: 'workhorse' })
    expect((await update).room.players[1].racerId).toBe('workhorse')
    expect(await call(guests[0], 'select_car', { racerId: 'not-a-car' })).toMatchObject({ error: 'invalid_payload' })
  })
})

describe('racing', () => {
  it('moves only the sender’s car and streams positions', async () => {
    const { host, guests } = await roomWith(2)
    await call(guests[0], 'player_ready')
    const started = next(host, 'race_started')
    await call(host, 'start_race')
    await started
    host.emit('player_input', { seq: 1, tick: 1, dir: -1 })
    // A forged input naming someone else is rejected by the schema.
    host.emit('player_input', { seq: 2, tick: 2, dir: 1, playerId: guests[0].you.id })
    // Pedals arrive on their own event; a bad pedal value is rejected.
    host.emit('player_pedal', { seq: 2, tick: 2, pedal: 1 })
    guests[0].emit('player_pedal', { seq: 1, tick: 2, pedal: 5 })
    await new Promise((resolve) => setTimeout(resolve, 150))
    const snap = await next(guests[0], 'player_state_updated')
    const lanes = Object.fromEntries(snap.players.map((p) => [p.id, p.lane]))
    expect(lanes[host.you.id]).toBe(0)
    expect(lanes[guests[0].you.id]).toBe(1)
    const sync = await next(host, 'player_state_sync')
    expect(sync.ackSeq).toBe(2)
    expect(sync.state.lane).toBe(0)
    expect(sync.state.pedal).toBe(1)
  })

  it('finishes the race, ranks players and saves the result', async () => {
    const { host, guests } = await roomWith(2)
    await call(guests[0], 'player_ready')
    const started = next(host, 'race_started')
    await call(host, 'start_race')
    await started
    const finished = next(host, 'race_finished')
    // Both leave the race... the guest leaves; the host is now the only
    // active racer. Force a quick end by having the host leave too.
    await call(guests[0], 'leave_room')
    const room = mp.rooms.get(host.you && mp.players.get(host.you.id).roomCode)
    room.race.racers.get(host.you.id).timeline.state.distance = 1e9 // jump to the line
    const results = await finished
    expect(results.winner).toMatchObject({ id: host.you.id })
    expect(results.rankings.map((r) => r.status)).toEqual(['finished', 'left'])
    expect(results.rankings[0]).not.toHaveProperty('userId')
    expect(saved).toHaveLength(1)
    // Private rooms go back to the lobby, with ready reset.
    expect(room.status).toBe('lobby')
  })
})

describe('matchmaking', () => {
  it('matches players into one public race', async () => {
    const a = await connect()
    const b = await connect()
    const foundA = next(a, 'matchmaking_found')
    await call(a, 'find_match', { racerId: 'classic' })
    const res = await call(b, 'find_match', {})
    expect(res.room.isPublic).toBe(true)
    await foundA
    const [ca, cb] = await Promise.all([next(a, 'race_countdown'), next(b, 'race_countdown')])
    expect(ca.raceId).toBe(cb.raceId)
  })

  it('times out when nobody else is searching, and can be cancelled', async () => {
    const a = await connect()
    const timeout = next(a, 'matchmaking_timeout', 1000)
    await call(a, 'find_match', {})
    await timeout
    expect(mp.players.get(a.you.id).roomCode).toBeNull()

    await call(a, 'find_match', {})
    await call(a, 'cancel_matchmaking')
    expect(mp.rooms.size).toBe(0)
  })

  it('never puts players in a full or racing public room', async () => {
    const players = await Promise.all([1, 2, 3, 4, 5].map(() => connect()))
    for (const p of players.slice(0, 4)) await call(p, 'find_match', {})
    const res = await call(players[4], 'find_match', {})
    const first = mp.players.get(players[0].you.id).roomCode
    expect(res.room.code).not.toBe(first)
  })
})

describe('reconnection', () => {
  it('returns a reconnecting player to their room with the same id', async () => {
    const { host, code } = await roomWith(2)
    const guest = clients[1]
    const dropped = next(host, 'room_updated')
    guest.disconnect()
    expect((await dropped).room.players.find((p) => p.id === guest.you.id).connected).toBe(false)

    const again = connectClient(url, { auth: { playerToken: guest.token }, transports: ['websocket'], reconnection: false })
    clients.push(again)
    const joined = await next(again, 'room_joined')
    expect(joined).toMatchObject({ reconnected: true, you: guest.you.id, room: { code } })
  })

  it('removes a player who does not come back in time', async () => {
    const { host } = await roomWith(2)
    const guest = clients[1]
    const left = next(host, 'player_left', 2000)
    guest.disconnect()
    expect(await left).toMatchObject({ playerId: guest.you.id, reason: 'timeout' })
  })

  it('restores the race for a player who reconnects mid-race', async () => {
    const { host, guests } = await roomWith(2)
    await call(guests[0], 'player_ready')
    const started = next(guests[0], 'race_started')
    await call(host, 'start_race')
    await started
    const guest = guests[0]
    guest.disconnect()
    await new Promise((resolve) => setTimeout(resolve, 100))
    const again = connectClient(url, { auth: { playerToken: guest.token }, transports: ['websocket'], reconnection: false })
    clients.push(again)
    const joined = await next(again, 'room_joined')
    expect(joined.race).toMatchObject({ status: 'racing', own: { state: expect.objectContaining({ lane: 1 }) } })
    expect(joined.race.own.state.tick).toBeGreaterThan(0)
  })
})
