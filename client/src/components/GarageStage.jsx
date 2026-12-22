import { useEffect, useRef, useState } from 'react'
import { usePrefersReducedMotion } from '../hooks/useMediaQuery.js'
import { RacerPreview } from './RacerPreview.jsx'

/**
 * The racer on a slowly turning 3D platform. Shows the flat drawing until
 * the 3D code has loaded, and keeps it if 3D is not available.
 * `direction` ('next' or 'prev') is the way the player last browsed.
 */
export function GarageStage({ racer, direction }) {
  const containerRef = useRef(null)
  const garageRef = useRef(null)
  const racerRef = useRef(racer)
  const [ready, setReady] = useState(false)
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    let cancelled = false
    let garage = null
    import('../game/render3d/GarageView.js')
      .then(({ mountGarage }) => {
        if (cancelled) return
        garage = mountGarage(containerRef.current, { racer: racerRef.current, reducedMotion })
        garageRef.current = garage
        setReady(true)
      })
      .catch((error) => console.warn('The 3D garage is not available.', error))
    return () => {
      cancelled = true
      garageRef.current = null
      garage?.dispose()
      setReady(false)
    }
  }, [reducedMotion])

  useEffect(() => {
    if (racerRef.current === racer) return
    racerRef.current = racer
    garageRef.current?.setRacer(racer)
    if (reducedMotion || !direction) return
    // Slide in from the side the player browsed towards.
    const from = direction === 'next' ? '40%' : '-40%'
    containerRef.current.animate([{ transform: `translateX(${from})`, opacity: 0 }, {}], { duration: 150, easing: 'ease-out' })
  }, [racer, direction, reducedMotion])

  return (
    <div
      ref={containerRef}
      data-garage={ready ? '3d' : '2d'}
      className="relative grid aspect-[4/3] w-[clamp(64px,46cqw,220px)] place-items-center"
    >
      {!ready && <RacerPreview racer={racer} scale={1.5} />}
    </div>
  )
}
