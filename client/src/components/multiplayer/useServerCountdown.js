import { useEffect, useState } from 'react'

/**
 * Whole seconds left until a server time (rounded up), refreshed ten times
 * a second. Returns null without a target.
 */
export function useServerCountdown(targetServerTime, serverNow) {
  const [now, setNow] = useState(serverNow)
  useEffect(() => {
    if (targetServerTime === null) return undefined
    const timer = setInterval(() => setNow(serverNow()), 100)
    return () => clearInterval(timer)
  }, [targetServerTime, serverNow])
  return targetServerTime === null ? null : Math.ceil((targetServerTime - now) / 1000)
}
