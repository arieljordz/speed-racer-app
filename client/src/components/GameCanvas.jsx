import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RENDER3D } from '../game/config/gameConfig.js'
import { computeCanvasScale } from '../game/render/canvasScale.js'
import { RENDERER_STATUS } from '../game/render/rendererStatus.js'

// While the 3D view loads, nothing is drawn, so the picture does not jump
// from flat to 3D behind the menu.
const BLANK_VIEW = { render: (engine, alpha, ctx) => ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height) }

// The 3D view for each kind of game, loaded when first needed.
const VIEWS = {
  classic: () => import('../game/render3d/SceneView.js').then((m) => m.SceneView),
  race: () => import('../game/render3d/RaceView.js').then((m) => m.RaceView),
}

/**
 * Sizes the game canvases to fit their container without distorting the
 * game world, and hands them to the engine. Children (HUD, overlays) are
 * laid over the canvas at exactly its size.
 *
 * There are two canvases: WebGL for the 3D view, and a 2D one on top. The
 * 2D canvas carries flat effects in 3D, and the whole game when 3D
 * cannot start or fails. `view` picks the 3D view: 'classic' or 'race'.
 */
export function GameCanvas({ engine, view: viewName, onRendererStatus, children }) {
  const stageRef = useRef(null)
  const canvasRef = useRef(null)
  const canvas3dRef = useRef(null)
  // The running 3D scene and the latest size, shared by the two effects.
  const sceneRef = useRef(null)
  const sizeRef = useRef(null)
  const [frame, setFrame] = useState(null)
  const [status, setStatus] = useState(RENDERER_STATUS.loading)
  const statusHandler = useRef(onRendererStatus)
  useEffect(() => {
    statusHandler.current = onRendererStatus
  })

  useLayoutEffect(() => {
    if (!engine) return undefined
    const stage = stageRef.current
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')

    const resize = () => {
      const dpr = window.devicePixelRatio || 1
      const size = computeCanvasScale(stage.clientWidth, stage.clientHeight, dpr)
      if (!size) return
      sizeRef.current = [size.cssWidth, size.cssHeight, dpr]
      sceneRef.current?.resize(...sizeRef.current)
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

  useEffect(() => {
    if (!engine) return undefined
    const canvas = canvas3dRef.current
    let settled = false
    let scene = null

    const report = (next) => {
      setStatus(next)
      statusHandler.current?.(next)
    }
    const show2d = () => {
      sceneRef.current = null
      engine.setView(null)
      report(RENDERER_STATUS.view2d)
    }
    const show3d = () => {
      sceneRef.current = scene
      if (sizeRef.current) scene.resize(...sizeRef.current)
      engine.setView(view)
      // The first drawing may have failed and switched to 2D already.
      if (sceneRef.current) report(RENDERER_STATUS.view3d)
    }
    const view = {
      render: (...args) => {
        try {
          scene.render(...args)
        } catch (error) {
          console.error('The 3D view failed; continuing in 2D.', error)
          show2d()
        }
      },
    }
    // Phones may take the graphics context away, usually in the
    // background. Carry on in 2D (paused) until it comes back.
    const onLost = () => {
      if (!sceneRef.current) return
      // Online races have no pause; they just carry on in 2D.
      engine.pause?.()
      show2d()
    }
    const onRestored = () => {
      if (scene && !sceneRef.current) show3d()
    }

    // A race does not wait for anyone, so it is drawn in 2D meanwhile.
    if (viewName !== 'race') engine.setView(BLANK_VIEW)
    const giveUp = (error) => {
      if (settled) return
      settled = true
      console.warn('3D is not available; playing in 2D.', error)
      show2d()
    }
    const timer = setTimeout(() => giveUp(new Error('Loading took too long')), RENDER3D.loadTimeoutMs)
    VIEWS[viewName]()
      .then((View) => {
        if (settled) return
        scene = new View(canvas)
        settled = true
        canvas.addEventListener('webglcontextlost', onLost)
        canvas.addEventListener('webglcontextrestored', onRestored)
        show3d()
      })
      .catch(giveUp)
      .finally(() => clearTimeout(timer))

    return () => {
      settled = true
      clearTimeout(timer)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      sceneRef.current = null
      engine.setView(null)
      scene?.dispose()
    }
  }, [engine, viewName])

  return (
    <div ref={stageRef} className="game-stage">
      <div
        className="@container relative"
        data-renderer={status}
        style={frame ? { width: frame.width, height: frame.height } : { visibility: 'hidden' }}
      >
        <canvas
          ref={canvas3dRef}
          aria-hidden="true"
          className={`absolute inset-0 h-full w-full ${status === RENDERER_STATUS.view3d ? '' : 'invisible'}`}
        />
        <canvas
          ref={canvasRef}
          className="relative block h-full w-full"
          aria-label="Speed Racer game area"
          role="img"
        />
        {children}
      </div>
    </div>
  )
}
