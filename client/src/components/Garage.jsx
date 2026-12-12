import { useState } from 'react'
import { RACERS } from '../game/config/racers.js'
import { ChevronLeftIcon, ChevronRightIcon } from './icons.jsx'
import { MenuPanel } from './MenuPanel.jsx'
import { RacerPreview } from './RacerPreview.jsx'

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
      <div onKeyDown={onKeyDown} className="flex h-full flex-col items-center justify-center gap-3 text-center">
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Previous racer" onClick={() => browse(-1)} className="icon-button">
            <ChevronLeftIcon />
          </button>
          <div className="panel-card overflow-hidden p-1.5" aria-hidden="true">
            <RacerPreview key={racer.id} racer={racer} className={direction ? SLIDE_CLASS[direction] : undefined} />
          </div>
          <button type="button" aria-label="Next racer" onClick={() => browse(1)} className="icon-button">
            <ChevronRightIcon />
          </button>
        </div>

        {/* Announced to screen readers whenever the racer changes. */}
        <div aria-live="polite" className="flex flex-col items-center gap-1">
          <p className="flex items-center gap-2 font-display text-xl leading-none uppercase">
            <span
              aria-hidden="true"
              className="size-4 shrink-0 rounded-full border-2 border-ink"
              style={{ background: racer.colors.body }}
            />
            <span>{racer.name}</span> <span className="text-muted">#{racer.number}</span>
          </p>
          <p className="text-xs font-bold tracking-wider text-primary uppercase">{racer.role}</p>
          <p className="max-w-[26ch] text-white/85 italic">“{racer.tagline}”</p>
          <p className="text-xs text-muted tabular-nums">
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
