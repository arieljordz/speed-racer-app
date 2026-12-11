import { useEffect, useState } from 'react'

function matches(query) {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches
}

/** True while the CSS media query matches; updates when it changes. */
export function useMediaQuery(query) {
  const [isMatch, setIsMatch] = useState(() => matches(query))

  useEffect(() => {
    const media = window.matchMedia(query)
    const onChange = () => setIsMatch(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [query])

  return isMatch
}

/** True when the primary pointer is a finger (phones, tablets). */
export function useIsTouchDevice() {
  return useMediaQuery('(pointer: coarse)')
}

export function usePrefersReducedMotion() {
  return useMediaQuery('(prefers-reduced-motion: reduce)')
}
