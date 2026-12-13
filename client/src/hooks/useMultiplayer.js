import { useCallback, useEffect, useRef, useState } from 'react'

const NOTICE_MS = 3500

const LEFT_REASONS = {
  left: 'left the room',
  kicked: 'was removed by the host',
  timeout: 'lost connection',
  declined: 'declined the race',
  missed: "didn't accept in time",
}

/**
 * Multiplayer state for the UI: connection, room, race and results. Server
 * events update it; positions go straight to the engine and never through
 * React state.
 *
 * @param {{ client: import('../services/multiplayerClient.js').MultiplayerClient,
 *           engine: import('../game/multiplayer/MultiplayerEngine.js').MultiplayerEngine }} options
 */
export function useMultiplayer({ client, engine }) {
  const [connection, setConnection] = useState({ status: 'connecting', message: null })
  const [you, setYou] = useState(null)
  const [room, setRoom] = useState(null)
  const [race, setRace] = useState(null)
  const [standings, setStandings] = useState([])
  const [results, setResults] = useState(null)
  const [matchFound, setMatchFound] = useState(null)
  const [notices, setNotices] = useState([])
  const [busy, setBusy] = useState(false)
  const youRef = useRef(null)
  const noticeId = useRef(0)

  const notify = useCallback((text, tone = 'info') => {
    const id = ++noticeId.current
    setNotices((list) => [...list.slice(-2), { id, text, tone }])
    setTimeout(() => setNotices((list) => list.filter((n) => n.id !== id)), NOTICE_MS)
  }, [])

  const enterRace = useCallback(
    (info) => {
      if (!info) return
      setRace({ raceId: info.raceId, startAt: info.startAt, status: info.status ?? 'countdown', entrants: info.entrants })
      setResults(null)
      setMatchFound(null)
      engine.startRace(info, youRef.current?.id)
    },
    [engine],
  )

  const leaveRace = useCallback(() => {
    setRace(null)
    setStandings([])
    engine.stopRace()
  }, [engine])

  useEffect(() => {
    const offs = [
      client.on('connect', () => {
        setConnection({ status: 'connected', message: null })
        // After a reconnect, make sure our view matches the server's
        // (the room may have closed or the race ended meanwhile).
        client.request('request_state').then((reply) => {
          if (!reply?.ok) return
          setRoom(reply.room)
          if (reply.race) enterRace(reply.race)
          else if (engine.race) leaveRace()
        })
      }),
      client.on('disconnect', () => setConnection({ status: 'reconnecting', message: null })),
      client.on('reconnecting', () => setConnection((c) => (c.status === 'connected' ? c : { status: 'reconnecting', message: null }))),
      client.on('connect_error', (error) =>
        setConnection({
          status: 'error',
          message:
            error?.message === 'invalid_player'
              ? 'Your multiplayer identity was rejected. Reload the page.'
              : "Can't reach the race server. Retrying…",
        }),
      ),
      client.on('session', (data) => {
        youRef.current = data.you
        setYou(data.you)
      }),
      client.on('room_created', (data) => setRoom(data.room)),
      client.on('room_joined', (data) => {
        setRoom(data.room)
        if (data.reconnected) notify('Reconnected')
        if (data.race) enterRace(data.race)
      }),
      client.on('room_updated', (data) => setRoom(data.room)),
      client.on('player_joined', (data) => notify(`${data.player.name} joined`)),
      client.on('player_left', (data) => notify(`${data.name} ${LEFT_REASONS[data.reason] ?? 'left'}`)),
      client.on('kicked', (data) => {
        setRoom(null)
        leaveRace()
        notify(data.message, 'error')
      }),
      client.on('race_countdown', enterRace),
      client.on('race_started', (data) => setRace((r) => (r && r.raceId === data.raceId ? { ...r, status: 'racing' } : r))),
      client.on('player_state_updated', (snapshot) => engine.applySnapshot(snapshot)),
      client.on('player_state_sync', (data) => engine.race?.raceId === data.raceId && engine.applyServerState(data)),
      client.on('leaderboard_updated', (data) => setStandings(data.standings)),
      client.on('player_finished', (data) => {
        if (data.playerId !== youRef.current?.id) notify(`${data.name} finished${data.place ? ` #${data.place}` : ''}`)
      }),
      client.on('race_finished', (data) => {
        setResults(data)
        leaveRace()
        if (data.roomClosed) setRoom(null)
      }),
      // A full room is waiting for everyone to accept (sent again on every
      // accept, and to a player who reconnects in time).
      client.on('matchmaking_found', (data) => {
        setRoom(data.room)
        setMatchFound({
          deadline: data.deadline,
          acceptMs: data.acceptMs,
          accepted: data.accepted,
          needed: data.needed,
          youAccepted: data.youAccepted,
        })
      }),
      // Someone declined or did not answer: back to searching.
      client.on('matchmaking_resumed', (data) => {
        setRoom(data.room)
        setMatchFound(null)
        notify(data.message)
      }),
      client.on('matchmaking_timeout', (data) => {
        setRoom(null)
        setMatchFound(null)
        notify(data.message, 'error')
      }),
      client.on('error_message', (data) => notify(data.message, 'error')),
    ]
    client.connect().catch(() =>
      setConnection({ status: 'error', message: 'Multiplayer could not load. Check your connection and try again.' }),
    )
    return () => {
      for (const off of offs) off()
      client.disconnect()
    }
  }, [client, engine, enterRace, leaveRace, notify])

  /** Runs a request, showing its error message if it fails. */
  const run = useCallback(
    async (event, payload) => {
      setBusy(true)
      try {
        const reply = await client.request(event, payload)
        if (!reply?.ok && reply?.error === 'offline') notify(reply.message, 'error')
        return reply
      } finally {
        setBusy(false)
      }
    },
    [client, notify],
  )

  const actions = {
    createRoom: (racerId) => run('create_room', { racerId }),
    joinRoom: (code, racerId) => run('join_room', { code, racerId }),
    leaveRoom: async () => {
      const reply = await run('leave_room')
      setRoom(null)
      leaveRace()
      setResults(null)
      return reply
    },
    setReady: (ready) => run(ready ? 'player_ready' : 'player_not_ready'),
    selectCar: (racerId) => run('select_car', { racerId }),
    setName: async (name) => {
      const reply = await run('set_name', { name })
      if (reply?.ok) {
        client.rememberName(name)
        youRef.current = reply.you
        setYou(reply.you)
      }
      return reply
    },
    startRace: () => run('start_race'),
    kick: (playerId) => run('kick_player', { playerId }),
    findMatch: (racerId) => run('find_match', { racerId }),
    cancelMatch: async () => {
      const reply = await run('cancel_matchmaking')
      setRoom(null)
      setMatchFound(null)
      return reply
    },
    acceptMatch: async () => {
      setMatchFound((m) => (m ? { ...m, youAccepted: true } : m))
      const reply = await run('accept_match')
      if (!reply?.ok) setMatchFound((m) => (m ? { ...m, youAccepted: false } : m))
      return reply
    },
    declineMatch: async () => {
      const reply = await run('decline_match')
      setRoom(null)
      setMatchFound(null)
      notify('You declined the race.')
      return reply
    },
    rematch: async () => {
      setResults(null)
      return run('request_rematch')
    },
    closeResults: () => setResults(null),
  }

  return { connection, you, room, race, standings, results, matchFound, notices, busy, ...actions }
}
