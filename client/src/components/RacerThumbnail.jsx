import { useEffect, useState } from 'react'
import { RacerPreview } from './RacerPreview.jsx'

/**
 * Small picture of a racer for menus: a still of the 3D car, or the flat
 * drawing until that is ready (and if 3D is not available).
 */
export function RacerThumbnail({ racer, className = '' }) {
  const [stills, setStills] = useState(null)

  useEffect(() => {
    let cancelled = false
    import('../game/render3d/GarageView.js')
      .then(({ racerStills }) => {
        if (!cancelled) setStills(racerStills())
      })
      // The flat drawing stays; GameCanvas reports why 3D is missing.
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  if (!stills) return <RacerPreview racer={racer} scale={1} className={className} />
  return <img src={stills[racer.id]} alt="" width="40" height="40" className={`block size-10 rounded-xl bg-[#585d6a] ${className}`} />
}
