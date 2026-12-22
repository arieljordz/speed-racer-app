/** Shown if Play is pressed before the 3D view has finished loading. */
export function LoadingRace() {
  return (
    <div className="overlay-backdrop grid h-full place-items-center">
      <p role="status" className="screen-title text-2xl motion-safe:animate-pulse">
        Loading…
      </p>
    </div>
  )
}
