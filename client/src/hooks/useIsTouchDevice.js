import { useEffect, useState } from 'react'

const QUERY = '(pointer: coarse)'

function matches() {
  return typeof window !== 'undefined' && window.matchMedia(QUERY).matches
}

/** True when the primary pointer is a finger (phones, tablets). */
export function useIsTouchDevice() {
  const [isTouch, setIsTouch] = useState(matches)

  useEffect(() => {
    const media = window.matchMedia(QUERY)
    const onChange = () => setIsTouch(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  return isTouch
}
