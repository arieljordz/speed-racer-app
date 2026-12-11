import { MenuPanel } from './MenuPanel.jsx'

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })

export function HighScores({ topScores, onBack }) {
  return (
    <MenuPanel title="High scores" titleId="high-scores-title" onBack={onBack} focusBack>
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
    </MenuPanel>
  )
}
