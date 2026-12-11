import { useLayoutEffect, useRef, useState } from 'react'
import { computeCanvasScale } from '../game/render/canvasScale.js'

/**
 * Sizes the game canvas to fit its container without distorting the game
 * world, and hands the drawing context to the engine. Children (HUD,
 * overlays) are laid over the canvas at exactly its size.
 */
export function GameCanvas({ engine, children }) {
  const stageRef = useRef(null)
  const canvasRef = useRef(null)
  const [frame, setFrame] = useState(null)

  useLayoutEffect(() => {
    if (!engine) return undefined
    const stage = stageRef.current
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d', { alpha: false })

    const resize = () => {
      const size = computeCanvasScale(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1)
      if (!size) return
      // Setting width/height clears the canvas and resets context state.
      canvas.width = size.canvasWidth
      canvas.height = size.canvasHeight
      ctx.setTransform(size.pixelScale, 0, 0, size.pixelScale, 0, 0)
      engine.setContext(ctx)
      setFrame((prev) =>
        prev && prev.width === size.cssWidth && prev.height === size.cssHeight
          ? prev
          : { width: size.cssWidth, height: size.cssHeight },
      )
    }

    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(stage)
    // Browser zoom and moving between screens change the pixel ratio
    // without resizing the stage.
    window.addEventListener('resize', resize)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', resize)
      engine.setContext(null)
    }
  }, [engine])

  return (
    <div ref={stageRef} className="game-stage">
      <div
        className="@container relative"
        style={frame ? { width: frame.width, height: frame.height } : { visibility: 'hidden' }}
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full [image-rendering:pixelated]"
          aria-label="Retro Racing game area"
          role="img"
        />
        {children}
      </div>
    </div>
  )
}
