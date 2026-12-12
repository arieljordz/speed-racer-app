import { getRacer } from '../../game/config/racers.js'
import { formatRaceTime, ordinal } from './format.js'

const STATUS_TEXT = { finished: null, dnf: 'DNF', left: 'Left', racing: 'DNF' }

/**
 * Final rankings, decided by the server. Private rooms can race again or
 * go back to the lobby; public races end here (find another or leave).
 */
export function RaceResults({ results, youId, onRaceAgain, onLobby, onMenu }) {
  const mine = results.rankings.find((r) => r.id === youId)
  const won = results.winner?.id === youId
  return (
    <section
      aria-labelledby="results-title"
      className="overlay-panel absolute inset-0 flex flex-col items-center justify-center-safe gap-3 overflow-y-auto bg-page/92 p-3 text-white uppercase motion-safe:animate-panel-in"
    >
      <h2 id="results-title" className="screen-title text-[clamp(1.5rem,12cqw,2.5rem)] leading-none">
        {won ? 'You win!' : 'Results'}
      </h2>
      {mine && (
        <p role="status" className="text-sm tracking-widest">
          {mine.status === 'finished' ? `${ordinal(mine.place)} place · ${formatRaceTime(mine.finishTime)}` : 'Did not finish'}
        </p>
      )}
      {!results.winner && <p className="text-xs normal-case text-muted">Nobody reached the finish line.</p>}

      <table className="w-full max-w-72 border-separate border-spacing-y-1.5 text-[clamp(11px,4.5cqw,14px)] [&_tbody_td]:bg-panel [&_tbody_td]:px-2 [&_tbody_td]:py-1.5 [&_tbody_td:first-child]:rounded-l-xl [&_tbody_td:last-child]:rounded-r-xl [&_th]:px-2">
        <caption className="sr-only">Final rankings</caption>
        <thead className="text-muted">
          <tr>
            <th scope="col" className="text-left font-normal">#</th>
            <th scope="col" className="text-left font-normal">Racer</th>
            <th scope="col" className="text-right font-normal">Time</th>
            <th scope="col" className="text-right font-normal" title="Crashes">
              <span aria-hidden="true">💥</span>
              <span className="sr-only">Crashes</span>
            </th>
            <th scope="col" className="text-right font-normal" title="Bumps">
              <span aria-hidden="true">🤜</span>
              <span className="sr-only">Bumps</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {results.rankings.map((r) => (
            <tr key={r.id} className={r.id === youId ? 'text-primary' : ''}>
              <td className="font-display tabular-nums">{r.place}</td>
              <td className="max-w-28 truncate normal-case">
                <span
                  aria-hidden="true"
                  className="mr-1.5 inline-block size-[0.75em] rounded-full border border-ink"
                  style={{ background: getRacer(r.racerId).colors.body }}
                />
                {r.name}
              </td>
              <td className="text-right tabular-nums">{STATUS_TEXT[r.status] ?? formatRaceTime(r.finishTime)}</td>
              <td className="text-right tabular-nums">{r.crashes}</td>
              <td className="text-right tabular-nums">{r.bumps ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {mine && (
        <p className="text-xs tracking-widest text-muted">
          {mine.distance} m · {mine.carsPassed} cars passed · race {formatRaceTime(results.duration)}
        </p>
      )}

      <div className="flex flex-col items-stretch gap-2">
        <button type="button" autoFocus onClick={onRaceAgain} className="menu-button">
          {results.roomClosed ? 'Find another race' : 'Race again'}
        </button>
        {!results.roomClosed && (
          <button type="button" onClick={onLobby} className="menu-button-secondary">
            Back to lobby
          </button>
        )}
        <button type="button" onClick={onMenu} className="menu-button-secondary">
          Leave
        </button>
      </div>
    </section>
  )
}
