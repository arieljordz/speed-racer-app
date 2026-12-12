import { useState } from 'react'
import { getRacer } from '../../game/config/racers.js'
import { ConnectionBadge } from './ConnectionBadge.jsx'
import { roomLink } from './format.js'

function PlayerRow({ player, isMe, canKick, onKick }) {
  const racer = getRacer(player.racerId)
  return (
    <li className="flex items-center gap-2 rounded border border-white/15 bg-black/40 px-2 py-1.5">
      <span
        aria-hidden="true"
        className="inline-block size-3 shrink-0 rounded-sm border border-black"
        style={{ background: racer.colors.body }}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold normal-case">
          {player.name}
          {isMe && <span className="text-white/60"> (you)</span>}
        </span>
        <span className="block text-[0.8em] text-white/60">
          {racer.name} #{racer.number}
          {player.isHost && <span className="text-yellow-300"> · Host</span>}
        </span>
      </span>
      {!player.connected ? (
        <span className="text-[0.8em] text-red-300">Offline</span>
      ) : player.isHost ? null : (
        <span className={`text-[0.8em] font-bold ${player.ready ? 'text-green-400' : 'text-white/50'}`}>
          {player.ready ? 'Ready' : 'Not ready'}
        </span>
      )}
      {canKick && (
        <button
          type="button"
          onClick={onKick}
          aria-label={`Remove ${player.name}`}
          className="grid size-8 shrink-0 place-items-center rounded border border-white/30 text-red-300 hover:border-red-300 focus-visible:outline-2 focus-visible:outline-yellow-300"
        >
          <span aria-hidden="true">✕</span>
        </button>
      )}
    </li>
  )
}

/**
 * Private-room lobby: room code with copy/share, players and their status,
 * ready toggle, car choice, and the host's Start and Remove controls.
 */
export function Lobby({ mp, onGarage }) {
  const { room, you } = mp
  const [copied, setCopied] = useState(false)
  const me = room.players.find((p) => p.id === you?.id)
  const isHost = room.hostId === you?.id
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(room.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }
  const share = () =>
    navigator
      .share({ title: 'Retro Racing', text: `Race me in Retro Racing! Room code: ${room.code}`, url: roomLink(room.code) })
      .catch(() => {})

  const waitingFor = room.players.filter((p) => !p.isHost && (!p.ready || !p.connected)).length
  let startHint = null
  if (room.players.length < room.minPlayers) startHint = `Waiting for players (need ${room.minPlayers})`
  else if (waitingFor > 0) startHint = `Waiting for ${waitingFor} player${waitingFor > 1 ? 's' : ''} to be ready`

  return (
    <section
      aria-labelledby="lobby-title"
      className="overlay-panel absolute inset-0 flex flex-col gap-2 overflow-y-auto bg-black/85 p-3 font-mono text-[clamp(10px,5cqw,14px)] text-white uppercase"
    >
      <h2 id="lobby-title" className="text-center text-lg font-bold tracking-widest text-yellow-300">
        Lobby
      </h2>
      <ConnectionBadge connection={mp.connection} />

      <div className="flex flex-col items-center gap-1 rounded border-2 border-yellow-300/60 p-2">
        <span className="text-xs tracking-widest text-white/70">Room code</span>
        <span className="text-2xl font-bold tracking-[0.3em] text-yellow-300 tabular-nums" aria-label={`Room code ${room.code.split('').join(' ')}`}>
          {room.code}
        </span>
        <div className="flex gap-2">
          <button type="button" onClick={copy} className="menu-button-secondary min-w-0">
            {copied ? 'Copied!' : 'Copy'}
          </button>
          {canShare && (
            <button type="button" onClick={share} className="menu-button-secondary min-w-0">
              Share
            </button>
          )}
        </div>
      </div>

      <h3 className="text-xs tracking-widest text-white/70">
        Players {room.players.length}/{room.maxPlayers}
      </h3>
      <ul className="flex flex-col gap-1.5">
        {room.players.map((player) => (
          <PlayerRow
            key={player.id}
            player={player}
            isMe={player.id === you?.id}
            canKick={isHost && player.id !== you?.id}
            onKick={() => mp.kick(player.id)}
          />
        ))}
      </ul>

      <div className="mt-auto flex flex-col items-stretch gap-2 pt-2">
        {isHost ? (
          <>
            <button type="button" onClick={mp.startRace} disabled={!room.canStart || mp.busy} className="menu-button disabled:opacity-50">
              Start race
            </button>
            {startHint && <p className="text-center text-xs normal-case text-white/70">{startHint}</p>}
          </>
        ) : (
          <button
            type="button"
            autoFocus
            onClick={() => mp.setReady(!me?.ready)}
            disabled={mp.busy}
            aria-pressed={Boolean(me?.ready)}
            className={me?.ready ? 'menu-button-secondary' : 'menu-button'}
          >
            {me?.ready ? 'Not ready' : 'Ready'}
          </button>
        )}
        <div className="flex gap-2">
          <button type="button" onClick={onGarage} disabled={me?.ready} className="menu-button-secondary min-w-0 flex-1 disabled:opacity-50">
            Change car
          </button>
          <button type="button" onClick={mp.leaveRoom} className="menu-button-secondary min-w-0 flex-1">
            Leave
          </button>
        </div>
      </div>
    </section>
  )
}
