import { useState } from 'react'
import { isValidName } from '../../services/multiplayerClient.js'
import { MenuPanel } from '../MenuPanel.jsx'
import { ConnectionBadge } from './ConnectionBadge.jsx'
import { ROOM_CODE_PATTERN } from './format.js'


/**
 * Multiplayer start screen: choose a name, then create a private room,
 * join one with a code, or find a public race.
 */
export function MultiplayerMenu({ mp, racer, signedInName, initialCode = '', onBack }) {
  // Empty means keep the current name (it arrives from the server after mount).
  const [name, setName] = useState('')
  const [code, setCode] = useState(initialCode)
  const [error, setError] = useState(null)
  const connected = mp.connection.status === 'connected'
  const typedName = name.trim()
  const nameChanged = !signedInName && mp.you && typedName !== '' && typedName !== mp.you.name

  // Saves a changed name first, so the room shows it from the start.
  const withName = async (action) => {
    setError(null)
    if (nameChanged) {
      if (!isValidName(name)) {
        setError('Names are 2–16 letters, numbers, spaces, _ . or -')
        return
      }
      const reply = await mp.setName(typedName)
      if (!reply?.ok) return setError(reply?.message ?? 'Could not save your name.')
    }
    const reply = await action()
    if (reply && !reply.ok) setError(reply.message)
  }

  const normalizedCode = code.trim().toUpperCase()
  const onJoin = (event) => {
    event.preventDefault()
    if (!ROOM_CODE_PATTERN.test(normalizedCode)) {
      setError('Room codes are 6 letters and numbers.')
      return
    }
    withName(() => mp.joinRoom(normalizedCode, racer.id))
  }

  return (
    <MenuPanel title="Multiplayer" titleId="mp-menu-title" onBack={onBack}>
      <div className="flex flex-col gap-3 uppercase">
        <ConnectionBadge connection={mp.connection} />

        <label className="flex flex-col gap-1 text-xs tracking-widest">
          <span className="text-muted">Your name</span>
          {signedInName ? (
            <span className="font-bold normal-case text-primary">{signedInName}</span>
          ) : (
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={16}
              autoComplete="nickname"
              className="mp-input normal-case"
              placeholder={mp.you?.name ?? 'Racer name'}
            />
          )}
        </label>

        <p className="text-xs tracking-widest">
          <span className="text-muted">Car </span>
          <span className="inline-flex items-center gap-1.5 font-bold">
            <span aria-hidden="true" className="size-3 rounded-full border-2 border-ink" style={{ background: racer.colors.body }} />
            {racer.name} #{racer.number}
          </span>
        </p>

        <button
          type="button"
          disabled={!connected || mp.busy}
          onClick={() => withName(() => mp.findMatch(racer.id))}
          className="menu-button disabled:opacity-50"
        >
          Find race
        </button>
        <button
          type="button"
          disabled={!connected || mp.busy}
          onClick={() => withName(() => mp.createRoom(racer.id))}
          className="menu-button-secondary disabled:opacity-50"
        >
          Create private room
        </button>

        <form onSubmit={onJoin} className="flex flex-col gap-1">
          <label htmlFor="mp-room-code" className="text-xs tracking-widest text-muted">
            Room code
          </label>
          <div className="flex gap-2">
            <input
              id="mp-room-code"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              inputMode="text"
              placeholder="ABC123"
              className="mp-input min-w-0 flex-1 text-center tracking-[0.3em]"
            />
            <button type="submit" disabled={!connected || mp.busy} className="menu-button-secondary min-w-0 disabled:opacity-50">
              Join
            </button>
          </div>
        </form>

        {error && (
          <p role="alert" className="text-xs normal-case text-stop">
            {error}
          </p>
        )}
      </div>
    </MenuPanel>
  )
}
