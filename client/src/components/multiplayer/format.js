// Small helpers shared by the multiplayer screens.

// Same alphabet as the server's room codes: no look-alikes (0/O, 1/I/L).
export const ROOM_CODE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$/

/** Join link for a room: opening it goes straight to the join screen. */
export function roomLink(code, origin = window.location.origin) {
  return `${origin}/?room=${code}`
}

/** Seconds as m:ss.cc, or -- when missing. */
export function formatRaceTime(seconds) {
  if (seconds === null || seconds === undefined) return '--'
  const m = Math.floor(seconds / 60)
  const s = seconds - m * 60
  return `${m}:${s.toFixed(2).padStart(5, '0')}`
}

/** 1 -> 1st, 2 -> 2nd, 11 -> 11th ... */
export function ordinal(n) {
  const lastTwo = n % 100
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`
}
