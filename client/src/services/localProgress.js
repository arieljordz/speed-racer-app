// Guest progress kept in browser storage: best score, the local top
// scores and settings. The key is versioned so a future format change can
// migrate or discard old data safely. Every field is validated on load, so
// missing, corrupt or outdated data falls back to defaults.
import { DEFAULT_RACER_ID, isRacerId } from '../game/config/racers.js'

export const STORAGE_KEY = 'retro-racing:v1'

export const TOP_SCORES_LIMIT = 5

export const DEFAULT_SETTINGS = Object.freeze({
  sound: true,
  music: true,
  vibration: true,
  // Accelerate and brake (Up/Down, W/S, or the on-screen pedals).
  speedControls: true,
})

/** Returns window.localStorage, or null if it is unavailable or blocked. */
function defaultStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    // Some browsers throw on access when storage is disabled.
    return null
  }
}

function isCount(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function validEntry(entry) {
  return (
    entry !== null &&
    typeof entry === 'object' &&
    isCount(entry.score) &&
    isCount(entry.distance) &&
    Number.isFinite(entry.date)
  )
}

function readSettings(raw) {
  const settings = { ...DEFAULT_SETTINGS }
  if (raw && typeof raw === 'object') {
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (typeof raw[key] === 'boolean') settings[key] = raw[key]
    }
  }
  return settings
}

function readRaw(storage) {
  if (!storage) return null
  try {
    const raw = storage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

/**
 * @returns {{ bestScore: number, topScores: Array<{ score: number, distance: number, date: number }>, settings: typeof DEFAULT_SETTINGS, racerId: string }}
 */
export function loadProgress(storage = defaultStorage()) {
  const data = readRaw(storage)
  const obj = data && typeof data === 'object' ? data : {}

  const topScores = Array.isArray(obj.topScores)
    ? obj.topScores
        .filter(validEntry)
        .map(({ score, distance, date }) => ({ score, distance, date }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP_SCORES_LIMIT)
    : []
  const storedBest = isCount(obj.bestScore) ? obj.bestScore : 0

  return {
    bestScore: Math.max(storedBest, topScores[0]?.score ?? 0),
    topScores,
    settings: readSettings(obj.settings),
    racerId: isRacerId(obj.racerId) ? obj.racerId : DEFAULT_RACER_ID,
  }
}

function saveProgress(progress, storage) {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(progress))
    return true
  } catch {
    // Storage full or blocked: keep values for this session only.
    return false
  }
}

/**
 * Records a finished run: updates the best score and the top-scores table.
 * @param {{ score: number, distance: number }} run
 * @returns {{ bestScore: number, isNewBest: boolean, rank: number | null, topScores: Array }}
 *   rank is the 1-based position in the top scores, or null if it missed.
 */
export function recordRun(run, storage = defaultStorage(), now = Date.now()) {
  const progress = loadProgress(storage)
  if (!isCount(run?.score) || !isCount(run?.distance)) {
    return { bestScore: progress.bestScore, isNewBest: false, rank: null, topScores: progress.topScores }
  }

  const entry = { score: run.score, distance: run.distance, date: now }
  // A new run ranks below equal older scores.
  const insertAt = progress.topScores.findIndex((e) => run.score > e.score)
  const topScores = [...progress.topScores]
  topScores.splice(insertAt === -1 ? topScores.length : insertAt, 0, entry)
  topScores.length = Math.min(topScores.length, TOP_SCORES_LIMIT)
  const index = topScores.indexOf(entry)

  const isNewBest = run.score > progress.bestScore
  const bestScore = Math.max(progress.bestScore, run.score)
  // Only write when something changed.
  if (index !== -1 || isNewBest) saveProgress({ ...progress, bestScore, topScores }, storage)

  return { bestScore, isNewBest, rank: index === -1 ? null : index + 1, topScores }
}

/** Saves settings, keeping scores untouched. Returns the cleaned settings. */
export function saveSettings(settings, storage = defaultStorage()) {
  const progress = loadProgress(storage)
  const cleaned = readSettings(settings)
  saveProgress({ ...progress, settings: cleaned }, storage)
  return cleaned
}

/** Saves the chosen racer, keeping everything else. Returns the saved ID. */
export function saveRacer(racerId, storage = defaultStorage()) {
  const progress = loadProgress(storage)
  const cleaned = isRacerId(racerId) ? racerId : DEFAULT_RACER_ID
  saveProgress({ ...progress, racerId: cleaned }, storage)
  return cleaned
}
