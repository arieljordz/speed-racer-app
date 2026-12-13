import { ConnectionBadge } from './ConnectionBadge.jsx'
import { MatchFoundDialog } from './MatchFoundDialog.jsx'

/**
 * Public matchmaking: who has been found so far and a Cancel button, then
 * the accept popup once the room is full.
 */
export function Matchmaking({ mp, serverNow }) {
  const { room, matchFound } = mp
  const size = room.matchSize ?? room.maxPlayers
  return (
    <section
      aria-labelledby="mm-title"
      className="overlay-panel absolute inset-0 flex flex-col items-center justify-center-safe gap-3 overflow-y-auto bg-page/92 p-4 text-center text-white uppercase motion-safe:animate-panel-in"
    >
      <h2 id="mm-title" className="screen-title text-[clamp(1.1rem,8cqw,1.6rem)] leading-none">
        {matchFound ? 'Race found!' : 'Finding racers'}
      </h2>
      <ConnectionBadge connection={mp.connection} />
      <p role="status" aria-live="polite" className="text-sm tracking-widest">
        {`${room.players.length} of ${size} racers`}
      </p>
      {!matchFound && <span aria-hidden="true" className="text-2xl motion-safe:animate-pulse">· · ·</span>}
      <ul className="flex w-full max-w-56 flex-col gap-1 text-xs normal-case">
        {room.players.map((p) => (
          <li key={p.id} className="truncate rounded-lg border-2 border-ink bg-panel px-2 py-1.5">
            {p.name}
            {p.id === mp.you?.id && ' (you)'}
          </li>
        ))}
      </ul>
      <button type="button" autoFocus onClick={mp.cancelMatch} className="menu-button-secondary">
        Cancel
      </button>
      {matchFound && (
        <MatchFoundDialog
          // A new accept phase (new deadline) gets a fresh dialog and focus.
          key={matchFound.deadline}
          matchFound={matchFound}
          serverNow={serverNow}
          onAccept={mp.acceptMatch}
          onDecline={mp.declineMatch}
        />
      )}
    </section>
  )
}
