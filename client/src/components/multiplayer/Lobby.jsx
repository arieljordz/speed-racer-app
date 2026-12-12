import { useState } from 'react'
import { getRacer } from '../../game/config/racers.js'
import { CloseIcon } from '../icons.jsx'
import { ConnectionBadge } from './ConnectionBadge.jsx'
import { roomLink } from './format.js'

function PlayerRow({ player, isMe, canKick, onKick }) {
  const racer = getRacer(player.racerId)
  return (
    <li className="flex items-center gap-2 rounded-xl border-2 border-ink bg-panel px-2 py-1.5">
      <span
        aria-hidden="true"
        className="inline-block size-3 shrink-0 rounded-full border-2 border-ink"
        style={{ background: racer.colors.body }}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold normal-case">
          {player.name}
          {isMe && <span className="text-muted"> (you)</span>}
        </span>
        <span className="block text-[0.8em] text-muted">
          {racer.name} #{racer.number}
          {player.isHost && <span className="text-primary"> · Host</span>}
        </span>
      </span>
      {!player.connected ? (
        <span className="text-[0.8em] text-stop">Offline</span>
      ) : player.isHost ? null : (
        <span className={`text-[0.8em] font-bold ${player.ready ? 'text-go' : 'text-muted'}`}>
          {player.ready ? 'Ready' : 'Not ready'}
        </span>
      )}
      {canKick && (
        <button
          type="button"
          onClick={onKick}
          aria-label={`Remove ${player.name}`}
          className="icon-button text-stop"
        >
          <CloseIcon />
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
      className="overlay-panel absolute inset-0 flex flex-col gap-2 overflow-y-auto bg-page/92 p-3 text-[clamp(10px,5cqw,14px)] text-white uppercase motion-safe:animate-panel-in"
    >
      <h2 id="lobby-title" className="screen-title text-center text-[clamp(1.1rem,8cqw,1.6rem)] leading-none">
        Lobby
      </h2>
      <ConnectionBadge connection={mp.connection} />

      <div className="flex flex-col items-center gap-1 panel-card border-primary p-2">
        <span className="text-xs tracking-widest text-muted">Room code</span>
        <span className="font-display text-3xl tracking-[0.2em] text-primary tabular-nums" aria-label={`Room code ${room.code.split('').join(' ')}`}>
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

      <h3 className="text-xs tracking-widest text-muted">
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
            {startHint && <p className="text-center text-xs normal-case text-muted">{startHint}</p>}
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
