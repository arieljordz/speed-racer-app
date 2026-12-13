import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  STORAGE_KEY,
  TOP_SCORES_LIMIT,
  loadProgress,
  recordRun,
  saveRacer,
  saveSettings,
} from './localProgress.js'

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    data,
  }
}

const throwingStorage = {
  getItem() {
    throw new Error('blocked')
  },
  setItem() {
    throw new Error('quota exceeded')
  },
}

const EMPTY = { bestScore: 0, topScores: [], settings: { ...DEFAULT_SETTINGS }, racerId: 'classic' }
const run = (score, distance = score) => ({ score, distance })

describe('loadProgress', () => {
  it('returns defaults when nothing is stored', () => {
    expect(loadProgress(memoryStorage())).toEqual(EMPTY)
  })

  it('returns defaults when storage is unavailable', () => {
    expect(loadProgress(null)).toEqual(EMPTY)
    expect(loadProgress(throwingStorage)).toEqual(EMPTY)
  })

  it('recovers from corrupt or invalid data', () => {
    for (const raw of ['not json', 'null', '42', '[]', '{"bestScore":"lots"}', '{"bestScore":-5}', '{"bestScore":1.5}']) {
      expect(loadProgress(memoryStorage({ [STORAGE_KEY]: raw }))).toEqual(EMPTY)
    }
  })

  it('reads data saved by the Phase 2 format (best score only)', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ bestScore: 1234 }) })
    expect(loadProgress(storage)).toEqual({ ...EMPTY, bestScore: 1234 })
  })

  it('drops invalid top-score entries and invalid settings', () => {
    const storage = memoryStorage({
      [STORAGE_KEY]: JSON.stringify({
        topScores: [
          { score: 50, distance: 40, date: 1 },
          { score: 'x', distance: 1, date: 1 },
          null,
          { score: 90, distance: 80, date: 2, extra: true },
        ],
        settings: { sound: false, music: 'loud', unknown: true },
      }),
    })
    const progress = loadProgress(storage)
    expect(progress.topScores).toEqual([
      { score: 90, distance: 80, date: 2 },
      { score: 50, distance: 40, date: 1 },
    ])
    expect(progress.bestScore).toBe(90)
    expect(progress.settings).toEqual({ ...DEFAULT_SETTINGS, sound: false })
  })
})

describe('recordRun', () => {
  it('records new best scores and ignores lower ones for the best', () => {
    const storage = memoryStorage()
    expect(recordRun(run(500), storage, 1)).toMatchObject({ bestScore: 500, isNewBest: true, rank: 1 })
    expect(recordRun(run(300), storage, 2)).toMatchObject({ bestScore: 500, isNewBest: false, rank: 2 })
    expect(recordRun(run(800), storage, 3)).toMatchObject({ bestScore: 800, isNewBest: true, rank: 1 })
    expect(loadProgress(storage).bestScore).toBe(800)
  })

  it('keeps only the top scores, highest first', () => {
    const storage = memoryStorage()
    for (const [i, score] of [10, 70, 30, 90, 50, 20, 60].entries()) recordRun(run(score), storage, i)
    const { topScores } = loadProgress(storage)
    expect(topScores).toHaveLength(TOP_SCORES_LIMIT)
    expect(topScores.map((e) => e.score)).toEqual([90, 70, 60, 50, 30])
  })

  it('reports no rank for a run that misses the table', () => {
    const storage = memoryStorage()
    for (let i = 0; i < TOP_SCORES_LIMIT; i++) recordRun(run(100 + i), storage, i)
    expect(recordRun(run(5), storage, 99)).toMatchObject({ rank: null, isNewBest: false })
  })

  it('ranks a tied score below the older entry', () => {
    const storage = memoryStorage()
    recordRun(run(100, 10), storage, 1)
    expect(recordRun(run(100, 20), storage, 2).rank).toBe(2)
  })

  it('ignores invalid runs', () => {
    const storage = memoryStorage()
    expect(recordRun(run(-1), storage).isNewBest).toBe(false)
    expect(recordRun({ score: Number.NaN, distance: 1 }, storage).rank).toBeNull()
    expect(storage.data.size).toBe(0)
  })

  it('still reports a new best when saving fails', () => {
    expect(recordRun(run(100), throwingStorage)).toMatchObject({ bestScore: 100, isNewBest: true })
  })

  it('keeps settings when recording runs', () => {
    const storage = memoryStorage()
    saveSettings({ ...DEFAULT_SETTINGS, music: false }, storage)
    recordRun(run(42), storage)
    expect(loadProgress(storage).settings.music).toBe(false)
  })
})

describe('saveSettings', () => {
  it('saves settings without touching scores', () => {
    const storage = memoryStorage()
    recordRun(run(42), storage)
    saveSettings({ sound: false, music: false, vibration: true }, storage)
    const progress = loadProgress(storage)
    expect(progress.settings).toEqual({ sound: false, music: false, vibration: true })
    expect(progress.bestScore).toBe(42)
  })

  it('drops the old Speed controls setting (pedals are always on now)', () => {
    const storage = memoryStorage()
    saveSettings({ sound: true, music: false, vibration: true, speedControls: false }, storage)
    expect(loadProgress(storage).settings).toEqual({ sound: true, music: false, vibration: true })
  })

  it('cleans invalid values', () => {
    const storage = memoryStorage()
    expect(saveSettings({ sound: 'no', extra: 1 }, storage)).toEqual(DEFAULT_SETTINGS)
  })
})

describe('saveRacer', () => {
  it('saves the racer without touching scores or settings', () => {
    const storage = memoryStorage()
    recordRun(run(300), storage)
    saveSettings({ ...DEFAULT_SETTINGS, music: false }, storage)
    expect(saveRacer('coupe', storage)).toBe('coupe')
    const progress = loadProgress(storage)
    expect(progress).toMatchObject({ bestScore: 300, racerId: 'coupe' })
    expect(progress.settings.music).toBe(false)
  })

  it('keeps the racer when recording runs', () => {
    const storage = memoryStorage()
    saveRacer('veteran', storage)
    recordRun(run(50), storage)
    expect(loadProgress(storage).racerId).toBe('veteran')
  })

  it('falls back to the default racer for unknown or invalid IDs', () => {
    const storage = memoryStorage()
    expect(saveRacer('mystery', storage)).toBe('classic')
    for (const racerId of ['mystery', 42, null, '']) {
      const stored = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ racerId }) })
      expect(loadProgress(stored).racerId).toBe('classic')
    }
  })
})
