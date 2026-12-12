import { useLayoutEffect, useRef } from 'react'
import { usePrefersReducedMotion } from './useMediaQuery.js'

/** Ease-out cubic: fast at first, settling on the final value. */
export function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3)
}

/** The value shown `elapsed` ms into a count-up from 0 to `target`. */
export function countUpValue(target, elapsed, duration) {
  if (duration <= 0 || elapsed >= duration) return target
  return Math.round(target * easeOutCubic(Math.max(0, elapsed) / duration))
}

/**
 * Counts an element's text up from 0 to `target` (the Game Over score).
 * Attach the returned ref to an element with NO React children: the hook
 * owns its text and writes it directly, so React does not re-render every
 * frame. With reduced motion the final value is shown at once.
 */
export function useCountUp(target, duration = 900) {
  const ref = useRef(null)
  const reducedMotion = usePrefersReducedMotion()

  // Layout effect: the first value is in place before the browser paints.
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return undefined
    if (reducedMotion || target <= 0) {
      node.textContent = String(target)
      return undefined
    }
    let frame = 0
    let start = null
    const step = (now) => {
      if (start === null) start = now
      const elapsed = now - start
      node.textContent = String(countUpValue(target, elapsed, duration))
      if (elapsed < duration) frame = requestAnimationFrame(step)
    }
    node.textContent = '0'
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target, duration, reducedMotion])

  return ref
}
