import { describe, expect, it } from 'vitest'
import { STORAGE_KEY, loadProgress, recordScore } from './localProgress.js'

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

describe('localProgress', () => {
  it('returns defaults when nothing is stored', () => {
    expect(loadProgress(memoryStorage())).toEqual({ bestScore: 0 })
  })

  it('returns defaults when storage is unavailable', () => {
    expect(loadProgress(null)).toEqual({ bestScore: 0 })
    expect(loadProgress(throwingStorage)).toEqual({ bestScore: 0 })
  })

  it('recovers from corrupt or invalid data', () => {
    for (const raw of ['not json', 'null', '42', '{"bestScore":"lots"}', '{"bestScore":-5}', '{"bestScore":1.5}']) {
      expect(loadProgress(memoryStorage({ [STORAGE_KEY]: raw }))).toEqual({ bestScore: 0 })
    }
  })

  it('loads a valid saved best score', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ bestScore: 1234 }) })
    expect(loadProgress(storage).bestScore).toBe(1234)
  })

  it('saves only scores that beat the best', () => {
    const storage = memoryStorage()
    expect(recordScore(500, storage)).toEqual({ bestScore: 500, isNewBest: true })
    expect(recordScore(300, storage)).toEqual({ bestScore: 500, isNewBest: false })
    expect(recordScore(500, storage)).toEqual({ bestScore: 500, isNewBest: false })
    expect(recordScore(800, storage)).toEqual({ bestScore: 800, isNewBest: true })
    expect(loadProgress(storage).bestScore).toBe(800)
  })

  it('ignores invalid scores', () => {
    const storage = memoryStorage()
    expect(recordScore(-1, storage).isNewBest).toBe(false)
    expect(recordScore(Number.NaN, storage).isNewBest).toBe(false)
    expect(storage.data.size).toBe(0)
  })

  it('still reports a new best when saving fails', () => {
    expect(recordScore(100, throwingStorage)).toEqual({ bestScore: 100, isNewBest: true })
  })
})
