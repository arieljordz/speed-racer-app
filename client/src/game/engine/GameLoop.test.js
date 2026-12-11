import { describe, expect, it } from 'vitest'
import { GameLoop } from './GameLoop.js'

/** Fake requestAnimationFrame that the test advances by hand. */
function createFakeFrames() {
  let pending = null
  let nextId = 1
  return {
    requestFrame: (cb) => {
      pending = cb
      return nextId++
    },
    cancelFrame: () => {
      pending = null
    },
    /** Run the pending frame at the given timestamp (ms). */
    frame(timestamp) {
      const cb = pending
      pending = null
      cb?.(timestamp)
    },
    get hasPending() {
      return pending !== null
    },
  }
}

function runAtRefreshRate(hz, seconds) {
  const frames = createFakeFrames()
  let steps = 0
  let simulated = 0
  const loop = new GameLoop({
    update: (dt) => {
      steps++
      simulated += dt
    },
    render: () => {},
    fixedStep: 1 / 60,
    ...frames,
  })
  loop.start()
  const frameMs = 1000 / hz
  const total = Math.round(seconds * hz)
  for (let i = 0; i <= total; i++) frames.frame(i * frameMs)
  return { steps, simulated }
}

describe('GameLoop', () => {
  it('simulates the same amount of time at 60 Hz and 144 Hz', () => {
    const at60 = runAtRefreshRate(60, 2)
    const at144 = runAtRefreshRate(144, 2)
    expect(at60.simulated).toBeCloseTo(2, 1)
    expect(at144.simulated).toBeCloseTo(2, 1)
    expect(Math.abs(at60.steps - at144.steps)).toBeLessThanOrEqual(1)
  })

  it('always passes the fixed step to update', () => {
    const frames = createFakeFrames()
    const steps = new Set()
    const loop = new GameLoop({ update: (dt) => steps.add(dt), render: () => {}, fixedStep: 1 / 60, ...frames })
    loop.start()
    for (const t of [0, 7, 40, 41, 90, 133]) frames.frame(t)
    expect([...steps]).toEqual([1 / 60])
  })

  it('clamps a long gap so it cannot cause a burst of catch-up steps', () => {
    const frames = createFakeFrames()
    let steps = 0
    const loop = new GameLoop({
      update: () => steps++,
      render: () => {},
      fixedStep: 1 / 60,
      maxFrameTime: 0.25,
      ...frames,
    })
    loop.start()
    frames.frame(0)
    frames.frame(10_000) // 10 s later, e.g. a background tab
    expect(steps).toBe(15) // 0.25 s at 60 steps per second
  })

  it('passes an interpolation alpha between 0 and 1 to render', () => {
    const frames = createFakeFrames()
    const alphas = []
    const loop = new GameLoop({ update: () => {}, render: (a) => alphas.push(a), fixedStep: 1 / 60, ...frames })
    loop.start()
    for (let t = 0; t < 200; t += 7) frames.frame(t)
    for (const a of alphas) {
      expect(a).toBeGreaterThanOrEqual(0)
      expect(a).toBeLessThan(1)
    }
  })

  it('stops requesting frames after stop()', () => {
    const frames = createFakeFrames()
    const loop = new GameLoop({ update: () => {}, render: () => {}, ...frames })
    loop.start()
    frames.frame(0)
    expect(frames.hasPending).toBe(true)
    loop.stop()
    expect(frames.hasPending).toBe(false)
  })

  it('does not count paused time after a restart', () => {
    const frames = createFakeFrames()
    let simulated = 0
    const loop = new GameLoop({ update: (dt) => (simulated += dt), render: () => {}, fixedStep: 1 / 60, ...frames })
    loop.start()
    frames.frame(0)
    frames.frame(100)
    loop.stop()
    const before = simulated
    loop.start()
    frames.frame(5000) // first frame after restart: no time elapsed
    expect(simulated).toBe(before)
  })
})
