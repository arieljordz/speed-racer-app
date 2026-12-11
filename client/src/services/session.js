// The signed-in account, kept in local storage so it survives reloads and
// offline launches. The token is a bearer token for the API; it is not a
// password and expires on the server's schedule.
export const SESSION_KEY = 'retro-racing:session:v1'

function defaultStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

/** @returns {{ token: string, user: { id: string, username: string } } | null} */
export function loadSession(storage = defaultStorage()) {
  try {
    const data = JSON.parse(storage?.getItem(SESSION_KEY) ?? 'null')
    if (typeof data?.token === 'string' && typeof data?.user?.id === 'string' && typeof data?.user?.username === 'string') {
      return { token: data.token, user: { id: data.user.id, username: data.user.username } }
    }
  } catch {
    // Corrupt data: treat as signed out.
  }
  return null
}

export function saveSession(session, storage = defaultStorage()) {
  try {
    storage?.setItem(SESSION_KEY, JSON.stringify({ token: session.token, user: { id: session.user.id, username: session.user.username } }))
  } catch {
    // Storage blocked: the session lasts until the page closes.
  }
}

export function clearSession(storage = defaultStorage()) {
  try {
    storage?.removeItem(SESSION_KEY)
  } catch {
    // Nothing to clear.
  }
}
