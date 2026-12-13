import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { Server } from 'socket.io'
import { RaceSession } from '../race/RaceSession.js'
import { RACE_RULES } from '../race/raceSim.js'
import { saveRaceResults } from './persistence.js'
import {
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  createRoomSchema,
  findMatchSchema,
  handshakeSchema,
  inputSchema,
  pedalSchema,
  joinRoomSchema,
  kickSchema,
  selectCarSchema,
  setNameSchema,
} from './schemas.js'
import { TokenBucket } from './TokenBucket.js'

// Room states. A room is in exactly one; changing state is how duplicate
// starts are prevented (a start only happens from `lobby`).
export const ROOM_STATUS = { lobby: 'lobby', countdown: 'countdown', racing: 'racing' }

const MESSAGES = {
  invalid_payload: 'That request was not valid.',
  rate_limited: 'Slow down a little.',
  room_not_found: 'No room has that code. Check it and try again.',
  room_full: 'That room is full.',
  room_racing: 'That room is already racing. Try again when the race ends.',
  not_in_room: 'You are not in a room.',
  not_host: 'Only the host can do that.',
  not_ready: 'Everyone needs to be ready and connected first.',
  not_enough_players: 'More players are needed to start.',
  not_in_lobby: 'You can only do that in the lobby.',
  player_not_found: 'That player is not in this room.',
  public_room: 'Public rooms start automatically.',
  no_match: 'There is no race waiting for you to accept.',
  name_locked: 'Signed-in players race under their account name.',
}

/** Epoch milliseconds from a monotonic clock, shared with clients via time_sync. */
const defaultNow = () => performance.timeOrigin + performance.now()

/**
 * Real-time multiplayer over Socket.IO: player identity, private rooms,
 * public matchmaking and races. All state is in memory (rooms and races
 * are short-lived); finished races are saved through persistence.js.
 *
 * Identity: each browser sends a random secret `playerToken` it keeps in
 * local storage. It never leaves the server; other players only see the
 * public `id`. Reconnecting with the same token restores the player's
 * room and race. Signed-in players also send their JWT, which gives them
 * their account name and saves their race stats.
 */
export class MultiplayerServer {
  constructor(httpServer, config, { now = defaultNow, persist = saveRaceResults, logger = console } = {}) {
    this.config = config
    // Racers start one per lane, so a race holds at most laneCount players
    // (adding a lane raises the cap).
    const maxPlayers = Math.min(config.multiplayer.maxPlayers, RACE_RULES.laneCount)
    this.mp = {
      ...config.multiplayer,
      maxPlayers,
      minPlayers: Math.min(config.multiplayer.minPlayers, maxPlayers),
      matchSize: Math.min(config.multiplayer.matchSize, maxPlayers),
    }
    this.now = now
    this.persist = persist
    this.logger = logger
    /** token -> player */
    this.playersByToken = new Map()
    /** public id -> player */
    this.players = new Map()
    /** code -> room */
    this.rooms = new Map()

    this.io = new Server(httpServer, {
      serveClient: false,
      cors: { origin: config.corsOrigins, methods: ['GET', 'POST'] },
      // Browsers do not apply CORS to WebSocket upgrades, so check the
      // origin here too. Non-browser clients send no Origin.
      allowRequest: (req, callback) => {
        const origin = req.headers.origin
        callback(null, !origin || config.corsOrigins.includes(origin))
      },
      maxHttpBufferSize: 16_000,
      pingInterval: 10_000,
      pingTimeout: 8000,
    })

    this.io.use((socket, next) => {
      const parsed = handshakeSchema.safeParse(socket.handshake.auth ?? {})
      if (!parsed.success) return next(new Error('invalid_player'))
      socket.data.auth = parsed.data
      next()
    })
    this.io.on('connection', (socket) => this.onConnection(socket))
  }

  close() {
    for (const room of this.rooms.values()) this.clearRoomTimers(room)
    for (const player of this.players.values()) this.clearPlayerTimers(player)
    return new Promise((resolve) => this.io.close(() => resolve()))
  }

  // ---------------------------------------------------------------- identity

  accountFrom(authToken) {
    if (!authToken) return null
    try {
      const payload = jwt.verify(authToken, this.config.jwtSecret, { algorithms: ['HS256'] })
      return { userId: payload.sub, username: payload.username }
    } catch {
      return null
    }
  }

  onConnection(socket) {
    const { playerToken, name, racerId, authToken } = socket.data.auth
    const account = this.accountFrom(authToken)
    let player = this.playersByToken.get(playerToken)

    if (!player) {
      player = {
        token: playerToken,
        id: randomBytes(6).toString('base64url'),
        name: name ?? `Racer-${randomInt(1000, 10000)}`,
        userId: null,
        racerId: racerId ?? 'classic',
        socket: null,
        connected: false,
        roomCode: null,
        ready: false,
        lastSeen: this.now(),
        graceTimer: null,
        matchTimer: null,
        actions: new TokenBucket({ capacity: 12, perSecond: 6 }),
        inputs: new TokenBucket({ capacity: 14, perSecond: 12 }),
        // Pedal changes are sent only when they change, so a few a second is plenty.
        pedals: new TokenBucket({ capacity: 10, perSecond: 8 }),
      }
      this.playersByToken.set(playerToken, player)
      this.players.set(player.id, player)
    } else if (!player.roomCode) {
      // Between rooms, a reconnect may bring a new name or car.
      if (name) player.name = name
      if (racerId) player.racerId = racerId
    }
    if (account) {
      player.userId = account.userId
      player.name = account.username
    } else if (player.userId) {
      // Signed out since last time.
      player.userId = null
    }

    // The same player opened a second tab or reconnected before the old
    // socket timed out: the newest connection wins.
    const previous = player.socket
    player.socket = socket
    player.connected = true
    player.lastSeen = this.now()
    socket.data.player = player
    if (previous && previous !== socket) previous.disconnect(true)
    clearTimeout(player.graceTimer)
    player.graceTimer = null

    socket.emit('session', { you: this.publicPlayer(player), serverNow: this.now() })

    const room = this.roomOf(player)
    if (room) {
      socket.join(room.code)
      socket.emit('room_joined', { room: this.publicRoom(room), you: player.id, reconnected: true, race: this.raceInfo(room, player) })
      if (room.accept) socket.emit('matchmaking_found', this.acceptInfo(room, player))
      this.broadcastRoom(room)
    }

    this.bindEvents(socket, player)
    socket.on('disconnect', () => this.onDisconnect(socket, player))
  }

  onDisconnect(socket, player) {
    if (player.socket !== socket) return
    player.socket = null
    player.connected = false
    player.lastSeen = this.now()
    const room = this.roomOf(player)
    if (!room) {
      this.scheduleForget(player)
      return
    }
    this.broadcastRoom(room)
    // In a race the car keeps going and the player can come back at any
    // time; in a lobby they keep their place for a grace period.
    if (room.status === ROOM_STATUS.lobby) this.scheduleRemoval(player, room)
  }

  scheduleRemoval(player, room) {
    clearTimeout(player.graceTimer)
    player.graceTimer = setTimeout(() => {
      player.graceTimer = null
      if (!player.connected && player.roomCode === room.code) this.removeFromRoom(player, 'timeout')
      this.scheduleForget(player)
    }, this.mp.reconnectGraceMs)
  }

  /** Drops a disconnected player who is in no room, so memory stays bounded. */
  scheduleForget(player) {
    clearTimeout(player.graceTimer)
    player.graceTimer = setTimeout(() => {
      player.graceTimer = null
      if (player.connected || player.roomCode) return
      this.clearPlayerTimers(player)
      this.players.delete(player.id)
      this.playersByToken.delete(player.token)
    }, this.mp.reconnectGraceMs)
  }

  clearPlayerTimers(player) {
    clearTimeout(player.graceTimer)
    clearTimeout(player.matchTimer)
    player.graceTimer = null
    player.matchTimer = null
  }

  // ------------------------------------------------------------------ events

  bindEvents(socket, player) {
    // Wraps a handler with rate limiting, payload validation and a
    // consistent { ok, error, message } acknowledgement.
    const on = (event, schema, handler) => {
      socket.on(event, (payload, ack) => {
        if (typeof payload === 'function') {
          ack = payload
          payload = undefined
        }
        const reply = typeof ack === 'function' ? ack : () => {}
        if (player.socket !== socket) return
        if (!player.actions.take()) return this.fail(socket, reply, 'rate_limited')
        let data = payload
        if (schema) {
          const parsed = schema.safeParse(payload ?? {})
          if (!parsed.success) return this.fail(socket, reply, 'invalid_payload')
          data = parsed.data
        }
        try {
          const error = handler(data, reply)
          if (error) this.fail(socket, reply, error)
        } catch (err) {
          this.logger.error(`multiplayer ${event} failed:`, err)
          this.fail(socket, reply, 'server_error', 'Something went wrong on the server.')
        }
      })
    }

    socket.on('time_sync', (ack) => {
      if (typeof ack === 'function' && player.actions.take()) ack({ serverNow: this.now() })
    })

    on('create_room', createRoomSchema, (data, reply) => this.createRoom(player, data, reply))
    on('join_room', joinRoomSchema, (data, reply) => this.joinRoom(player, data, reply))
    on('leave_room', null, (data, reply) => {
      if (!this.roomOf(player)) return 'not_in_room'
      this.removeFromRoom(player, 'left')
      reply({ ok: true })
    })
    on('player_ready', null, (data, reply) => this.setReady(player, true, reply))
    on('player_not_ready', null, (data, reply) => this.setReady(player, false, reply))
    on('select_car', selectCarSchema, (data, reply) => this.selectCar(player, data.racerId, reply))
    on('set_name', setNameSchema, (data, reply) => this.setName(player, data.name, reply))
    on('start_race', null, (data, reply) => this.requestStart(player, reply))
    on('kick_player', kickSchema, (data, reply) => this.kick(player, data.playerId, reply))
    on('request_rematch', null, (data, reply) => this.rematch(player, reply))
    on('find_match', findMatchSchema, (data, reply) => this.findMatch(player, data, reply))
    on('cancel_matchmaking', null, (data, reply) => this.cancelMatchmaking(player, reply))
    on('accept_match', null, (data, reply) => this.acceptMatch(player, reply))
    on('decline_match', null, (data, reply) => this.declineMatch(player, reply))
    on('request_state', null, (data, reply) => {
      const room = this.roomOf(player)
      reply({ ok: true, room: room ? this.publicRoom(room) : null, you: player.id, race: room ? this.raceInfo(room, player) : null })
    })

    // Lane changes are frequent, so they skip acknowledgements and use
    // their own, larger rate limit.
    socket.on('player_input', (payload) => {
      if (player.socket !== socket) return
      if (!player.inputs.take()) return
      const parsed = inputSchema.safeParse(payload)
      if (!parsed.success) return
      const room = this.roomOf(player)
      if (!room?.race || room.status !== ROOM_STATUS.racing) return
      room.race.handleInput(player.id, parsed.data, this.now())
    })

    socket.on('player_pedal', (payload) => {
      if (player.socket !== socket) return
      if (!player.pedals.take()) return
      const parsed = pedalSchema.safeParse(payload)
      if (!parsed.success) return
      const room = this.roomOf(player)
      if (!room?.race || room.status !== ROOM_STATUS.racing) return
      room.race.handlePedal(player.id, parsed.data, this.now())
    })
  }

  fail(socket, reply, code, message = MESSAGES[code] ?? 'That did not work.') {
    socket.emit('error_message', { code, message })
    reply({ ok: false, error: code, message })
  }

  // ------------------------------------------------------------------- rooms

  roomOf(player) {
    return player.roomCode ? (this.rooms.get(player.roomCode) ?? null) : null
  }

  newRoomCode() {
    for (;;) {
      let code = ''
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)]
      if (!this.rooms.has(code)) return code
    }
  }

  newRoom(isPublic) {
    const room = {
      code: this.newRoomCode(),
      isPublic,
      status: ROOM_STATUS.lobby,
      hostId: null,
      players: [],
      race: null,
      raceId: null,
      raceTimer: null,
      countdownTimer: null,
      // Public rooms only: the accept phase once the room is full,
      // { deadline, accepted: Set of player ids, timer }.
      accept: null,
      lastResults: null,
      createdAt: this.now(),
    }
    this.rooms.set(room.code, room)
    return room
  }

  addToRoom(player, room) {
    const previous = this.roomOf(player)
    if (previous) this.removeFromRoom(player, 'left')
    room.players.push(player.id)
    if (!room.isPublic && !room.hostId) room.hostId = player.id
    player.roomCode = room.code
    player.ready = false
    player.socket?.join(room.code)
    player.socket?.to(room.code).emit('player_joined', { player: this.publicPlayer(player, room) })
  }

  createRoom(player, { racerId }, reply) {
    if (racerId) player.racerId = racerId
    const room = this.newRoom(false)
    this.addToRoom(player, room)
    const payload = { room: this.publicRoom(room), you: player.id }
    player.socket.emit('room_created', payload)
    reply({ ok: true, ...payload })
  }

  joinRoom(player, { code, racerId }, reply) {
    const room = this.rooms.get(code)
    if (!room || room.isPublic) return 'room_not_found'
    if (room.players.includes(player.id)) {
      reply({ ok: true, room: this.publicRoom(room), you: player.id, race: this.raceInfo(room, player) })
      return null
    }
    if (room.status !== ROOM_STATUS.lobby) return 'room_racing'
    if (room.players.length >= this.mp.maxPlayers) return 'room_full'
    if (racerId) player.racerId = racerId
    this.addToRoom(player, room)
    const payload = { room: this.publicRoom(room), you: player.id }
    player.socket.emit('room_joined', payload)
    reply({ ok: true, ...payload })
    this.broadcastRoom(room)
    return null
  }

  /** Takes a player out of their room (left, kicked or timed out). */
  removeFromRoom(player, reason) {
    const room = this.roomOf(player)
    if (!room) return
    room.players = room.players.filter((id) => id !== player.id)
    player.roomCode = null
    player.ready = false
    clearTimeout(player.matchTimer)
    player.matchTimer = null
    player.socket?.leave(room.code)
    if (room.race) room.race.markLeft(player.id)

    if (room.players.length === 0) {
      this.destroyRoom(room)
      return
    }
    if (room.hostId === player.id) room.hostId = room.isPublic ? null : room.players[0]
    this.io.to(room.code).emit('player_left', { playerId: player.id, name: player.name, reason })
    // Anyone leaving during the accept phase (declining, cancelling, not
    // answering) calls the match off; the rest keep searching.
    if (room.accept) this.resumeSearch(room)
    this.broadcastRoom(room)
  }

  destroyRoom(room) {
    this.clearRoomTimers(room)
    this.rooms.delete(room.code)
  }

  clearRoomTimers(room) {
    clearTimeout(room.countdownTimer)
    clearTimeout(room.accept?.timer)
    clearInterval(room.raceTimer)
    room.countdownTimer = room.raceTimer = null
    room.accept = null
  }

  setReady(player, ready, reply) {
    const room = this.roomOf(player)
    if (!room) return 'not_in_room'
    if (room.status !== ROOM_STATUS.lobby) return 'not_in_lobby'
    if (player.ready !== ready) {
      player.ready = ready
      this.io.to(room.code).emit('player_ready_updated', { playerId: player.id, ready })
      this.broadcastRoom(room)
    }
    reply({ ok: true })
    return null
  }

  selectCar(player, racerId, reply) {
    const room = this.roomOf(player)
    if (room && room.status !== ROOM_STATUS.lobby) return 'not_in_lobby'
    player.racerId = racerId
    if (room) this.broadcastRoom(room)
    reply({ ok: true })
    return null
  }

  setName(player, name, reply) {
    if (player.userId) return 'name_locked'
    const room = this.roomOf(player)
    if (room && room.status !== ROOM_STATUS.lobby) return 'not_in_lobby'
    player.name = name
    if (room) this.broadcastRoom(room)
    reply({ ok: true, you: this.publicPlayer(player) })
    return null
  }

  kick(host, playerId, reply) {
    const room = this.roomOf(host)
    if (!room) return 'not_in_room'
    if (room.hostId !== host.id) return 'not_host'
    if (room.status !== ROOM_STATUS.lobby) return 'not_in_lobby'
    const target = this.players.get(playerId)
    if (!target || target.roomCode !== room.code || target === host) return 'player_not_found'
    target.socket?.emit('kicked', { code: room.code, message: 'The host removed you from the room.' })
    this.removeFromRoom(target, 'kicked')
    reply({ ok: true })
    return null
  }

  /** Who may start: enough players, all connected, everyone but the host ready. */
  startBlocker(room) {
    if (room.status !== ROOM_STATUS.lobby) return 'not_in_lobby'
    if (room.players.length < this.mp.minPlayers) return 'not_enough_players'
    for (const id of room.players) {
      const p = this.players.get(id)
      if (!p?.connected || (id !== room.hostId && !p.ready)) return 'not_ready'
    }
    return null
  }

  requestStart(player, reply) {
    const room = this.roomOf(player)
    if (!room) return 'not_in_room'
    if (room.isPublic) return 'public_room'
    if (room.hostId !== player.id) return 'not_host'
    const blocker = this.startBlocker(room)
    if (blocker) return blocker
    this.startCountdown(room)
    reply({ ok: true })
    return null
  }

  rematch(player, reply) {
    const room = this.roomOf(player)
    if (!room) {
      // Public rooms close after a race: look for a new match instead.
      this.findMatch(player, {}, reply)
      return null
    }
    return this.setReady(player, true, reply)
  }

  // ------------------------------------------------------------- matchmaking

  findMatch(player, { racerId }, reply) {
    if (racerId) player.racerId = racerId
    const current = this.roomOf(player)
    if (current?.isPublic && current.status === ROOM_STATUS.lobby) {
      reply({ ok: true, room: this.publicRoom(current), you: player.id })
      return
    }
    // Only public rooms that are still searching: not started, not asking
    // for accepts, and with space.
    let room = null
    for (const candidate of this.rooms.values()) {
      if (
        candidate.isPublic &&
        candidate.status === ROOM_STATUS.lobby &&
        !candidate.accept &&
        candidate.players.length < this.mp.matchSize
      ) {
        if (!room || candidate.players.length > room.players.length) room = candidate
      }
    }
    room ??= this.newRoom(true)
    this.addToRoom(player, room)
    // Searching means ready to race.
    player.ready = true
    this.startSearchTimer(player, room)

    const payload = { room: this.publicRoom(room), you: player.id }
    player.socket?.emit('room_joined', payload)
    reply({ ok: true, ...payload })
    this.updateMatchmaking(room)
  }

  startSearchTimer(player, room) {
    clearTimeout(player.matchTimer)
    player.matchTimer = setTimeout(() => this.matchTimeout(player, room), this.mp.matchTimeoutMs)
  }

  updateMatchmaking(room) {
    if (!room.accept && room.players.length >= this.mp.matchSize) this.beginAccept(room)
    this.broadcastRoom(room)
  }

  /**
   * The room is full: everyone has acceptMs to accept. The race starts
   * only when all of them have; removeFromRoom and acceptTimeout are the
   * other ways the phase ends.
   */
  beginAccept(room) {
    room.accept = {
      deadline: this.now() + this.mp.acceptMs,
      accepted: new Set(),
      timer: setTimeout(() => this.acceptTimeout(room), this.mp.acceptMs),
    }
    // Nobody times out of searching while deciding.
    for (const id of room.players) {
      const p = this.players.get(id)
      if (!p) continue
      clearTimeout(p.matchTimer)
      p.matchTimer = null
    }
    this.sendAcceptState(room)
  }

  /** The accept popup's state, for one player. */
  acceptInfo(room, player) {
    return {
      room: this.publicRoom(room),
      deadline: room.accept.deadline,
      acceptMs: this.mp.acceptMs,
      accepted: room.accept.accepted.size,
      needed: room.players.length,
      youAccepted: room.accept.accepted.has(player.id),
    }
  }

  sendAcceptState(room) {
    for (const id of room.players) {
      const p = this.players.get(id)
      if (p) p.socket?.emit('matchmaking_found', this.acceptInfo(room, p))
    }
  }

  acceptMatch(player, reply) {
    const room = this.roomOf(player)
    if (!room?.isPublic || !room.accept) return 'no_match'
    room.accept.accepted.add(player.id)
    reply({ ok: true })
    if (room.players.every((id) => room.accept.accepted.has(id))) {
      clearTimeout(room.accept.timer)
      room.accept = null
      this.startCountdown(room)
      return null
    }
    this.sendAcceptState(room)
    return null
  }

  declineMatch(player, reply) {
    const room = this.roomOf(player)
    if (!room?.isPublic || !room.accept) return 'no_match'
    this.removeFromRoom(player, 'declined')
    reply({ ok: true })
    return null
  }

  /** Time is up: whoever has not accepted is out, the rest search on. */
  acceptTimeout(room) {
    if (!room.accept || !this.rooms.has(room.code)) return
    const { accepted } = room.accept
    // End the phase first, so removing each missing player does not tell
    // the other missing ones to keep searching.
    room.accept = null
    for (const id of room.players.filter((pid) => !accepted.has(pid))) {
      const p = this.players.get(id)
      if (!p) continue
      p.socket?.emit('matchmaking_timeout', { message: "You didn't accept the race in time." })
      this.removeFromRoom(p, 'missed')
    }
    if (this.rooms.has(room.code)) {
      this.resumeSearch(room)
      this.broadcastRoom(room)
    }
  }

  /** Calls off the accept phase; the players still here keep searching. */
  resumeSearch(room) {
    clearTimeout(room.accept?.timer)
    room.accept = null
    for (const id of room.players) {
      const p = this.players.get(id)
      if (!p) continue
      this.startSearchTimer(p, room)
      p.socket?.emit('matchmaking_resumed', {
        room: this.publicRoom(room),
        message: 'Not everyone accepted. Still searching…',
      })
    }
  }

  matchTimeout(player, room) {
    player.matchTimer = null
    if (player.roomCode !== room.code || room.status !== ROOM_STATUS.lobby || room.accept) return
    this.removeFromRoom(player, 'timeout')
    player.socket?.emit('matchmaking_timeout', { message: 'No other racers found. Try again in a moment.' })
  }

  cancelMatchmaking(player, reply) {
    const room = this.roomOf(player)
    if (room?.isPublic && room.status === ROOM_STATUS.lobby) this.removeFromRoom(player, 'left')
    reply({ ok: true })
  }

  // ------------------------------------------------------------------- races

  startCountdown(room) {
    // The status check makes a second start (double click, two events in
    // flight) a no-op.
    if (room.status !== ROOM_STATUS.lobby) return
    room.status = ROOM_STATUS.countdown
    room.raceId = randomUUID()

    const entrants = room.players.map((id) => this.players.get(id)).filter(Boolean)
    for (const p of entrants) {
      clearTimeout(p.matchTimer)
      p.matchTimer = null
    }
    const startAt = this.now() + this.mp.countdownMs
    room.race = new RaceSession({
      raceId: room.raceId,
      seed: randomInt(2 ** 31),
      startAt,
      entrants: entrants.map((p) => ({ id: p.id, name: p.name, racerId: p.racerId, userId: p.userId })),
      finishWindowMs: this.mp.finishWindowMs,
      maxRaceMs: this.mp.maxRaceMs,
    })
    room.raceStartedAt = new Date()

    for (const p of entrants) p.socket?.emit('race_countdown', this.raceInfo(room, p))
    this.broadcastRoom(room)

    room.countdownTimer = setTimeout(() => {
      room.countdownTimer = null
      if (!this.rooms.has(room.code) || room.race?.raceId !== room.raceId) return
      room.status = ROOM_STATUS.racing
      this.io.to(room.code).emit('race_started', { raceId: room.raceId, startAt })
      this.broadcastRoom(room)
      let ticks = 0
      room.raceTimer = setInterval(() => this.raceTick(room, ++ticks), this.mp.snapshotMs)
    }, Math.max(0, startAt - this.now()))
  }

  raceTick(room, ticks) {
    const race = room.race
    if (!race) return
    const now = this.now()
    for (const racer of race.update(now)) {
      const standing = race.rankings().find((r) => r.id === racer.id)
      this.io.to(room.code).emit('player_finished', {
        raceId: race.raceId,
        playerId: racer.id,
        name: racer.name,
        place: standing?.place ?? null,
        finishTime: standing?.finishTime ?? null,
      })
    }

    this.io.to(room.code).emit('player_state_updated', race.snapshot(now))
    // A bump changes cars their clients predicted: re-sync those right away.
    for (const id of race.takeBumped()) {
      const p = this.players.get(id)
      const own = race.ownState(id)
      if (p?.socket && own) p.socket.emit('player_state_sync', own)
    }
    // Each player's full state a few times a second, so their client can
    // check its prediction; the leaderboard at the same rate.
    if (ticks % 5 === 0) {
      for (const id of room.players) {
        const p = this.players.get(id)
        const own = race.ownState(id)
        if (p?.socket && own) p.socket.emit('player_state_sync', own)
      }
      this.io.to(room.code).emit('leaderboard_updated', { raceId: race.raceId, standings: this.publicStandings(race.rankings()) })
    }

    const reason = race.endReason(now)
    if (reason) this.finishRace(room, reason)
  }

  finishRace(room, reason) {
    const race = room.race
    if (!race || race.ended) return
    const rankings = race.end(this.now())
    clearInterval(room.raceTimer)
    room.raceTimer = null

    const winner = rankings[0]?.status === 'finished' ? rankings[0] : null
    const results = {
      raceId: race.raceId,
      reason,
      duration: Math.round((race.endedAt - race.startAt) / 100) / 10,
      winner: winner ? { id: winner.id, name: winner.name } : null,
      rankings: this.publicStandings(rankings),
      roomClosed: room.isPublic,
    }
    this.persist({ race, room, rankings, results, startTime: room.raceStartedAt }).catch((error) =>
      this.logger.error('Saving race results failed:', error),
    )

    room.race = null
    room.lastResults = results
    room.status = ROOM_STATUS.lobby
    this.io.to(room.code).emit('race_finished', results)

    if (room.isPublic) {
      // Public rooms are one race only: everyone goes back to the menu.
      for (const id of room.players) {
        const p = this.players.get(id)
        if (!p) continue
        p.roomCode = null
        p.ready = false
        p.socket?.leave(room.code)
        if (!p.connected) this.scheduleForget(p)
      }
      this.destroyRoom(room)
      return
    }

    for (const id of room.players) {
      const p = this.players.get(id)
      if (!p) continue
      p.ready = false
      if (!p.connected) this.scheduleRemoval(p, room)
    }
    this.broadcastRoom(room)
  }

  // --------------------------------------------------------------- payloads

  publicPlayer(player, room = this.roomOf(player)) {
    return {
      id: player.id,
      name: player.name,
      racerId: player.racerId,
      ready: player.ready,
      connected: player.connected,
      isHost: Boolean(room && room.hostId === player.id),
      isGuest: !player.userId,
    }
  }

  publicRoom(room) {
    return {
      code: room.code,
      isPublic: room.isPublic,
      status: room.status,
      hostId: room.hostId,
      maxPlayers: this.mp.maxPlayers,
      minPlayers: this.mp.minPlayers,
      matchSize: this.mp.matchSize,
      raceDistance: RACE_RULES.raceDistance,
      players: room.players.map((id) => this.players.get(id)).filter(Boolean).map((p) => this.publicPlayer(p, room)),
      canStart: !room.isPublic && this.startBlocker(room) === null,
      lastResults: room.lastResults,
    }
  }

  publicStandings(rankings) {
    return rankings.map(({ userId: _userId, ...entry }) => entry)
  }

  /** What a (re)joining client needs to show or rejoin the current race. */
  raceInfo(room, player) {
    const race = room.race
    if (!race || !race.has(player.id)) return null
    return {
      raceId: race.raceId,
      seed: race.seed,
      startAt: race.startAt,
      serverNow: this.now(),
      status: room.status,
      entrants: [...race.racers.values()].map((r) => ({ id: r.id, name: r.name, racerId: r.racerId, lane: r.lane })),
      own: race.ownState(player.id),
    }
  }

  broadcastRoom(room) {
    if (this.rooms.has(room.code)) this.io.to(room.code).emit('room_updated', { room: this.publicRoom(room) })
  }
}

/** Attaches multiplayer to the HTTP server the API listens on. */
export function attachMultiplayer(httpServer, config, options) {
  return new MultiplayerServer(httpServer, config, options)
}
