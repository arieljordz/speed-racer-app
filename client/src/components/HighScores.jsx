import { useEffect, useState } from 'react'
import { MenuPanel } from './MenuPanel.jsx'

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })

const TAB = { device: 'device', global: 'global' }

/**
 * Best runs on this device and, when online features are set up, the
 * global leaderboard.
 */
export function HighScores({ topScores, onBack, api, session }) {
  const [tab, setTab] = useState(TAB.device)
  const hasGlobal = Boolean(api?.isConfigured)

  return (
    <MenuPanel title="High scores" titleId="high-scores-title" onBack={onBack} focusBack>
      {hasGlobal && (
        <div role="group" aria-label="Which scores" className="mb-2 grid grid-cols-2 gap-1">
          {[
            [TAB.device, 'This device'],
            [TAB.global, 'Global'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={tab === value}
              onClick={() => setTab(value)}
              className={`min-h-11 rounded border-2 px-2 font-bold tracking-widest uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-300 ${
                tab === value ? 'border-yellow-300 bg-yellow-300 text-black' : 'border-white/30 bg-black/40 text-white hover:border-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {tab === TAB.global && hasGlobal ? <GlobalScores api={api} session={session} /> : <DeviceScores topScores={topScores} />}
    </MenuPanel>
  )
}

function DeviceScores({ topScores }) {
  return (
    <>
      {topScores.length === 0 ? (
        <p className="text-center text-white/75">No runs yet. Your best five runs will show up here.</p>
      ) : (
        <table className="w-full border-separate border-spacing-y-1 tabular-nums">
          <caption className="sr-only">Your best runs on this device</caption>
          <thead className="text-left text-white/60 uppercase">
            <tr>
              <th scope="col">#</th>
              <th scope="col" className="text-right">
                Score
              </th>
              <th scope="col" className="text-right">
                Dist
              </th>
              <th scope="col" className="text-right">
                Date
              </th>
            </tr>
          </thead>
          <tbody>
            {topScores.map((entry, i) => (
              <tr key={`${entry.date}-${i}`} className={i === 0 ? 'text-yellow-300' : undefined}>
                <td>{i + 1}</td>
                <td className="text-right font-bold">{entry.score}</td>
                <td className="text-right">{entry.distance} m</td>
                <td className="text-right text-white/70">{dateFormat.format(entry.date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-3 text-center text-white/60">Scores are saved on this device only.</p>
    </>
  )
}

function GlobalScores({ api, session }) {
  const token = session?.token
  // Keyed by token so a stale response for another account is ignored.
  const [state, setState] = useState({ key: null, data: null, error: null })

  useEffect(() => {
    let cancelled = false
    api
      .leaderboard({ token, limit: 10 })
      .then((data) => !cancelled && setState({ key: token, data, error: null }))
      .catch((error) => !cancelled && setState({ key: token, data: null, error: error.message }))
    return () => {
      cancelled = true
    }
  }, [api, token])

  const loaded = state.key === token && (state.data || state.error)
  if (!loaded) return <p className="text-center text-white/70" role="status">Loading…</p>
  if (state.error) return <p className="text-center text-red-300" role="alert">{state.error}</p>

  const { entries, me } = state.data
  const meListed = entries.some((entry) => entry.isMe)
  return (
    <>
      {entries.length === 0 ? (
        <p className="text-center text-white/75">No global scores yet. Be the first!</p>
      ) : (
        <table className="w-full border-separate border-spacing-y-1 tabular-nums">
          <caption className="sr-only">Global leaderboard</caption>
          <thead className="text-left text-white/60 uppercase">
            <tr>
              <th scope="col">#</th>
              <th scope="col">Player</th>
              <th scope="col" className="text-right">
                Score
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.rank} className={entry.isMe ? 'text-yellow-300' : undefined}>
                <td>{entry.rank}</td>
                <td className="max-w-0 truncate">{entry.username}</td>
                <td className="text-right font-bold">{entry.score}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-3 text-center text-white/60">
        {!session
          ? 'Sign in from the menu to post your scores here.'
          : me && !meListed
            ? `You are #${me.rank} with ${me.bestScore}.`
            : 'Each player’s best score.'}
      </p>
    </>
  )
}
