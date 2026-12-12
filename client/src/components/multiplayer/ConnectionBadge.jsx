const LABELS = {
  connecting: 'Connecting…',
  connected: 'Online',
  reconnecting: 'Reconnecting…',
  error: 'Offline',
}

const DOT = {
  connecting: 'bg-yellow-300 motion-safe:animate-pulse',
  connected: 'bg-green-400',
  reconnecting: 'bg-yellow-300 motion-safe:animate-pulse',
  error: 'bg-red-500',
}

/** Small status line for the connection to the race server. */
export function ConnectionBadge({ connection }) {
  return (
    <p role="status" aria-live="polite" className="flex items-center gap-2 text-xs tracking-widest">
      <span aria-hidden="true" className={`inline-block size-2.5 rounded-full ${DOT[connection.status]}`} />
      <span>{LABELS[connection.status]}</span>
      {connection.message && <span className="normal-case text-white/70">{connection.message}</span>}
    </p>
  )
}
