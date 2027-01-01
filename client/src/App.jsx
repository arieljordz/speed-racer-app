import { lazy, Suspense, useState } from 'react'
import { GamePage } from './pages/GamePage.jsx'
import { ServerNotice } from './components/ServerNotice.jsx'
import { ROOM_CODE_PATTERN } from './components/multiplayer/format.js'
import { api } from './services/api.js'

// Loaded only when opened, so Classic mode stays small and fully offline.
const MultiplayerPage = lazy(() => import('./pages/MultiplayerPage.jsx').then((m) => ({ default: m.MultiplayerPage })))

const API_URL = import.meta.env.VITE_API_URL ?? ''

/** A room code from a shared link (?room=ABC234), removed from the address bar. */
function takeRoomFromUrl() {
  if (typeof window === 'undefined') return ''
  const url = new URL(window.location.href)
  const code = (url.searchParams.get('room') ?? '').trim().toUpperCase()
  if (!url.searchParams.has('room')) return ''
  url.searchParams.delete('room')
  window.history.replaceState(null, '', url.pathname + url.search + url.hash)
  return ROOM_CODE_PATTERN.test(code) ? code : ''
}

// Set while multiplayer is open in this tab, so a reload (or the browser
// restoring a discarded tab) goes straight back to the room or race.
const MP_ACTIVE_KEY = 'retro-racing:mp-active:v1'

function multiplayerWasOpen() {
  try {
    return window.sessionStorage.getItem(MP_ACTIVE_KEY) === '1'
  } catch {
    return false
  }
}

function rememberMultiplayer(open) {
  try {
    if (open) window.sessionStorage.setItem(MP_ACTIVE_KEY, '1')
    else window.sessionStorage.removeItem(MP_ACTIVE_KEY)
  } catch {
    // Storage blocked: a reload returns to the main menu.
  }
}

export default function App() {
  const [initialCode] = useState(takeRoomFromUrl)
  const multiplayerAvailable = api.isConfigured
  const [mode, setModeState] = useState(() => {
    const open = multiplayerAvailable && Boolean(initialCode || multiplayerWasOpen())
    rememberMultiplayer(open)
    return open ? 'multiplayer' : 'classic'
  })
  const setMode = (next) => {
    rememberMultiplayer(next === 'multiplayer')
    setModeState(next)
  }

  return (
    <div className="app-shell">
      <ServerNotice />
      {mode === 'multiplayer' ? (
        <Suspense fallback={<p className="p-4 text-center text-white uppercase">Loading multiplayer…</p>}>
          <MultiplayerPage apiUrl={API_URL} initialCode={initialCode} onExit={() => setMode('classic')} />
        </Suspense>
      ) : (
        <GamePage onMultiplayer={multiplayerAvailable ? () => setMode('multiplayer') : undefined} />
      )}
    </div>
  )
}
