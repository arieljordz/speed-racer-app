// Guest progress kept in browser storage. The key is versioned so a
// future format change can migrate or discard old data safely.
export const STORAGE_KEY = 'retro-racing:v1'

const DEFAULTS = Object.freeze({ bestScore: 0 })

/** Returns window.localStorage, or null if it is unavailable or blocked. */
function defaultStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    // Some browsers throw on access when storage is disabled.
    return null
  }
}

function isValidScore(value) {
  return Number.isSafeInteger(value) && value >= 0
}

/**
 * Reads saved progress. Missing, corrupt or invalid data falls back to
 * defaults instead of throwing.
 * @returns {{ bestScore: number }}
 */
export function loadProgress(storage = defaultStorage()) {
  if (!storage) return { ...DEFAULTS }
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULTS }
    const data = JSON.parse(raw)
    return {
      bestScore: isValidScore(data?.bestScore) ? data.bestScore : DEFAULTS.bestScore,
    }
  } catch {
    return { ...DEFAULTS }
  }
}

/**
 * Saves a score if it beats the stored best.
 * @returns {{ bestScore: number, isNewBest: boolean }}
 */
export function recordScore(score, storage = defaultStorage()) {
  const { bestScore } = loadProgress(storage)
  if (!isValidScore(score) || score <= bestScore) return { bestScore, isNewBest: false }
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify({ bestScore: score }))
  } catch {
    // Storage full or blocked: keep the best score for this session only.
  }
  return { bestScore: score, isNewBest: true }
}
