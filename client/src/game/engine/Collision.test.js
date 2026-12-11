import { describe, expect, it } from 'vitest'
import { boxesOverlap } from './Collision.js'

const box = (x, y, width = 10, height = 10) => ({ x, y, width, height })

describe('boxesOverlap', () => {
  it('detects overlapping boxes', () => {
    expect(boxesOverlap(box(0, 0), box(5, 5))).toBe(true)
    expect(boxesOverlap(box(5, 5), box(0, 0))).toBe(true)
  })

  it('detects a box fully inside another', () => {
    expect(boxesOverlap(box(0, 0, 20, 20), box(5, 5, 2, 2))).toBe(true)
  })

  it('does not count boxes that only touch edges', () => {
    expect(boxesOverlap(box(0, 0), box(10, 0))).toBe(false) // side by side
    expect(boxesOverlap(box(0, 0), box(0, 10))).toBe(false) // stacked
    expect(boxesOverlap(box(0, 0), box(10, 10))).toBe(false) // corner
  })

  it('detects a one-unit overlap', () => {
    expect(boxesOverlap(box(0, 0), box(9, 0))).toBe(true)
    expect(boxesOverlap(box(0, 0), box(0, 9.5))).toBe(true)
  })

  it('does not detect separated boxes', () => {
    expect(boxesOverlap(box(0, 0), box(30, 0))).toBe(false)
    expect(boxesOverlap(box(0, 0), box(0, -30))).toBe(false)
  })
})
