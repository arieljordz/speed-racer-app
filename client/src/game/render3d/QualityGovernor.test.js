import { describe, expect, it } from 'vitest'
import { QualityGovernor } from './QualityGovernor.js'

const config = { levels: [1, 0.8, 0.5], slowFrameMs: 20, windowFrames: 10, maxFrameMs: 250, minGain: 0.1 }

/** Feeds whole windows of equally long frames; returns whether any changed the scale. */
function run(governor, ms, windows = 1) {
  let changed = false
  for (let i = 0; i < config.windowFrames * windows; i++) changed = governor.sample(ms) || changed
  return changed
}

describe('QualityGovernor', () => {
  it('stays at full sharpness while frames are fast', () => {
    const governor = new QualityGovernor(config)
    expect(run(governor, 16.7, 20)).toBe(false)
    expect(governor.scale).toBe(1)
  })

  it('steps down while frames are slow and each step helps', () => {
    const governor = new QualityGovernor(config)
    expect(run(governor, 40)).toBe(true)
    expect(governor.scale).toBe(0.8)
    run(governor, 30)
    // 30 ms helped but is still slow: the next window steps down again.
    expect(governor.scale).toBe(0.5)
    run(governor, 25, 5)
    expect(governor.scale).toBe(0.5)
  })

  it('undoes a step that does not help, such as on a 30 fps capped phone', () => {
    const governor = new QualityGovernor(config)
    run(governor, 33.3)
    expect(governor.scale).toBe(0.8)
    expect(run(governor, 33.3)).toBe(true)
    expect(governor.scale).toBe(1)
    expect(run(governor, 33.3, 5)).toBe(false)
    expect(governor.scale).toBe(1)
  })

  it('ignores pauses and hidden tabs', () => {
    const governor = new QualityGovernor(config)
    expect(run(governor, 5000, 5)).toBe(false)
    expect(governor.scale).toBe(1)
  })
})
