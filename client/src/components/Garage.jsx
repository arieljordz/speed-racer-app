import { useLayoutEffect, useRef, useState } from 'react'
import { COLORS } from '../game/config/gameConfig.js'
import { RACERS } from '../game/config/racers.js'
import { CAR_MAPS, drawRacer } from '../game/render/sprites.js'
import { MenuPanel } from './MenuPanel.jsx'

// Preview scene in sprite pixels: the racer on a short strip of road.
const SPRITE_WIDTH = CAR_MAPS.nova[0].length
const SPRITE_HEIGHT = CAR_MAPS.nova.length
const SCENE_WIDTH = SPRITE_WIDTH + 10
const SCENE_HEIGHT = SPRITE_HEIGHT + 4
// Whole-number scale keeps the pixel art crisp.
const PREVIEW_SCALE = 4

// Full class names, so Tailwind can find them in the source.
const SLIDE_CLASS = {
  next: 'motion-safe:animate-[garage-slide-next_150ms_ease-out]',
  prev: 'motion-safe:animate-[garage-slide-prev_150ms_ease-out]',
}

/**
 * Lets the player pick a racer. Racers differ only in looks. Left/Right
 * (or A/D) browse; Select saves and returns to the menu.
 */
export function Garage({ selectedId, onSelect, onBack }) {
  const startIndex = Math.max(0, RACERS.findIndex((racer) => racer.id === selectedId))
  const [index, setIndex] = useState(startIndex)
  // Direction of the last browse, for the slide animation.
  const [direction, setDirection] = useState(null)
  const racer = RACERS[index]
  const isSelected = racer.id === selectedId

  const browse = (step) => {
    setDirection(step > 0 ? 'next' : 'prev')
    setIndex((i) => (i + step + RACERS.length) % RACERS.length)
  }

  const onKeyDown = (event) => {
    const key = event.key.toLowerCase()
    const step = key === 'arrowleft' || key === 'a' ? -1 : key === 'arrowright' || key === 'd' ? 1 : 0
    if (!step) return
    // Owned here: the game's input handler must not also see it.
    event.preventDefault()
    event.stopPropagation()
    browse(step)
  }

  return (
    <MenuPanel title="Garage" titleId="garage-title" onBack={onBack}>
      <div onKeyDown={onKeyDown} className="flex h-full flex-col items-center justify-center gap-2 text-center">
        <div className="flex items-center gap-2">
          <ArrowButton label="Previous racer" onClick={() => browse(-1)}>
            ◀
          </ArrowButton>
          <div className="overflow-hidden" aria-hidden="true">
            <RacerPreview
              key={racer.id}
              racer={racer}
              className={direction ? SLIDE_CLASS[direction] : undefined}
            />
          </div>
          <ArrowButton label="Next racer" onClick={() => browse(1)}>
            ▶
          </ArrowButton>
        </div>

        {/* Announced to screen readers whenever the racer changes. */}
        <div aria-live="polite" className="flex flex-col items-center gap-0.5">
          <p className="text-lg font-bold tracking-widest uppercase" style={{ color: racer.colors.body }}>
            <span className="[text-shadow:1px_1px_0_#000,-1px_-1px_0_#000,1px_-1px_0_#000,-1px_1px_0_#000]">
              {racer.name}
            </span>{' '}
            <span className="text-white">#{racer.number}</span>
          </p>
          <p className="text-xs tracking-widest text-yellow-300 uppercase">{racer.role}</p>
          <p className="max-w-[24ch] text-white/80 italic">“{racer.tagline}”</p>
          <p className="text-xs text-white/50">
            {index + 1} / {RACERS.length}
          </p>
        </div>

        <button
          type="button"
          autoFocus
          onClick={() => onSelect(racer.id)}
          aria-label={isSelected ? `Keep ${racer.name}` : `Select ${racer.name}`}
          className="menu-button"
        >
          {isSelected ? 'Keep' : 'Select'}
        </button>
      </div>
    </MenuPanel>
  )
}

function ArrowButton({ label, onClick, children }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex size-12 shrink-0 items-center justify-center rounded border-2 border-white/40 bg-black/40 text-xl text-white hover:border-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-300"
    >
      {children}
    </button>
  )
}

/** Draws the racer on a strip of road, at a whole-number scale. */
function RacerPreview({ racer, className }) {
  const canvasRef = useRef(null)
  const cssWidth = SCENE_WIDTH * PREVIEW_SCALE
  const cssHeight = SCENE_HEIGHT * PREVIEW_SCALE

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1))
    canvas.width = cssWidth * dpr
    canvas.height = cssHeight * dpr
    const ctx = canvas.getContext('2d')
    ctx.setTransform(PREVIEW_SCALE * dpr, 0, 0, PREVIEW_SCALE * dpr, 0, 0)
    ctx.imageSmoothingEnabled = false

    ctx.fillStyle = COLORS.road
    ctx.fillRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT)
    // Lane dashes either side of the car.
    ctx.fillStyle = COLORS.laneDash
    for (let y = 0; y < SCENE_HEIGHT; y += 5) {
      ctx.fillRect(1, y, 1, 3)
      ctx.fillRect(SCENE_WIDTH - 2, y, 1, 3)
    }
    drawRacer(ctx, racer, SCENE_WIDTH / 2, 2, SPRITE_WIDTH, SPRITE_HEIGHT)
  }, [racer, cssWidth, cssHeight])

  return (
    <canvas
      ref={canvasRef}
      className={`block [image-rendering:pixelated] ${className ?? ''}`}
      style={{ width: cssWidth, height: cssHeight }}
    />
  )
}
