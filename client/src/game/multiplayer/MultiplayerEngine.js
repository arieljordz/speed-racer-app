import { COLORS, EFFECTS, ENEMY, MOTION, WORLD } from '../config/gameConfig.js'
import { getRacer } from '../config/racers.js'
import { Road } from '../entities/Road.js'
import { drawBrakeLights, drawCrash } from '../render/effects.js'
import { ENEMY_MODELS, TREAD_FRAMES, TREAD_STEP, drawCar, drawRacer } from '../render/sprites.js'
import { InputHandler } from '../systems/InputHandler.js'
import { FINISH_UNITS, PLAYER_Y, RACE_RULES, RacerTimeline, laneX, startLaneFor, statesMatch } from './raceSim.js'

const STEP = RACE_RULES.step
const STEP_MS = STEP * 1000
// Most simulation steps run in one frame; more than this (a long-hidden
// tab) is skipped forward without reading input.
const MAX_STEPS_PER_FRAME = 240
const HUD_INTERVAL_MS = 100
// Rivals are solid (they can bump you), and blink like your own car while
// they are inside their protection window after a crash or bump.
const PROTECTED_ALPHA = 0.45
// The client keeps 3 s of history so it can replay its own inputs on top
// of a slightly old server state.
const CLIENT_REWIND_TICKS = 180

export const MP_EVENT = { move: 'move', pass: 'pass', crash: 'crash', bump: 'bump', finish: 'finish' }

/**
 * Draws a multiplayer race and predicts the local car.
 *
 * The local car runs the same deterministic simulation as the server
 * (raceSim.js), so lane changes respond instantly. Each input is sent with
 * the tick it was made at; the server applies it at that tick. A few times
 * a second the server sends its own copy of our car: if it disagrees with
 * ours at that tick, ours is replaced and our later inputs replayed.
 *
 * Rivals come from server snapshots and are drawn as solid cars, offset by
 * the difference in distance (scaled like traffic, so a rival dodging a car
 * on their road is seen dodging it on yours too). Bumps between racers are
 * not predicted: the server decides them on settled ticks and re-syncs the
 * cars involved, so a bump shows up about 0.3 s after contact.
 *
 * Like GameEngine, it knows nothing about React: the page passes in a
 * clock and callbacks.
 */
export class MultiplayerEngine {
  constructor({
    serverNow,
    sendInput,
    sendPedal = () => {},
    onHud = () => {},
    onEvent = () => {},
    requestFrame = (cb) => requestAnimationFrame(cb),
    cancelFrame = (id) => cancelAnimationFrame(id),
  }) {
    this.serverNow = serverNow
    this.sendInput = sendInput
    this.sendPedal = sendPedal
    this.onHud = onHud
    this.onEvent = onEvent
    this.requestFrame = requestFrame
    this.cancelFrame = cancelFrame
    this.reducedMotion = false
    this.ctx = null
    this.road = new Road()
    // There is no pausing an online race; Space/Escape do nothing here.
    this.input = new InputHandler({ onPause: () => {} })
    this.race = null
    this.frameId = null
    this.frame = this.frame.bind(this)
    this.lastHudAt = 0
    this.corrections = 0
  }

  setContext(ctx) {
    this.ctx = ctx
    if (ctx) {
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      this.render()
    }
  }

  setReducedMotion(reducedMotion) {
    this.reducedMotion = reducedMotion
  }

  setHandlers({ onHud, onEvent }) {
    if (onHud) this.onHud = onHud
    if (onEvent) this.onEvent = onEvent
  }

  /**
   * Starts (or rejoins) a race.
   * @param {{ raceId: string, seed: number, startAt: number, entrants: object[], own?: { state: object } }} info
   * @param {string} selfId the local player's public id
   */
  startRace(info, selfId) {
    if (this.race?.raceId === info.raceId) {
      if (info.own) this.applyServerState(info.own)
      return
    }
    // Our starting lane: from the server, else our place in room order.
    const me = info.entrants.findIndex((e) => e.id === selfId)
    const lane = info.entrants[me]?.lane ?? startLaneFor(Math.max(0, me))
    const timeline = new RacerTimeline(info.seed, { maxRewindTicks: CLIENT_REWIND_TICKS, lane })
    if (info.own?.state) timeline.resetTo(info.own.state)
    this.race = {
      raceId: info.raceId,
      startAt: info.startAt,
      selfId,
      timeline,
      seq: Math.max(0, info.own?.ackSeq ?? 0),
      entrants: new Map(info.entrants.map((e) => [e.id, { ...e, racer: getRacer(e.racerId) }])),
      rivals: new Map(),
      crash: null,
      lastCrashes: timeline.state.crashes,
      lastBumps: timeline.state.bumps,
      lastPassed: timeline.state.carsPassed,
      finishedNotified: timeline.state.finished,
    }
    this.input.setEnabled(false)
    this.startLoop()
  }

  stopRace() {
    this.race = null
    this.input.setEnabled(false)
    this.stopLoop()
    this.road.reset()
    this.render()
  }

  destroy() {
    this.stopLoop()
    this.input.setEnabled(false)
    this.race = null
    this.ctx = null
  }

  startLoop() {
    if (this.frameId === null) this.frameId = this.requestFrame(this.frame)
  }

  stopLoop() {
    if (this.frameId !== null) this.cancelFrame(this.frameId)
    this.frameId = null
  }

  /** The race tick the server is on now. */
  targetTick() {
    // Same formula as the server (RaceSession.currentTick).
    return Math.max(0, Math.floor((this.serverNow() - this.race.startAt) / STEP_MS + 1e-6))
  }

  frame() {
    this.frameId = null
    if (!this.race) return
    this.simulate()
    this.render()
    this.emitHud(false)
    this.frameId = this.requestFrame(this.frame)
  }

  /** Steps the local car up to the server's current tick, reading input each step. */
  simulate() {
    const race = this.race
    const timeline = race.timeline
    const target = this.targetTick()
    const started = this.serverNow() >= race.startAt
    this.input.setEnabled(started && !timeline.state.finished)

    let steps = 0
    while (timeline.state.tick < target) {
      if (steps++ >= MAX_STEPS_PER_FRAME) {
        timeline.advanceTo(target)
        break
      }
      this.input.update(STEP)
      const tick = timeline.state.tick
      this.input.consumeMoves((dir) => {
        if (timeline.state.finished) return
        race.seq++
        timeline.addInput(tick, dir, race.seq)
        this.sendInput({ seq: race.seq, tick, dir })
        this.onEvent(MP_EVENT.move)
      })
      // Pedals are sent only when they change. Comparing with the predicted
      // state (not the last thing sent) also re-sends after a re-sync.
      const pedal = this.input.pedal
      if (pedal !== timeline.state.pedal && !timeline.state.finished) {
        race.seq++
        timeline.addPedal(tick, pedal, race.seq)
        this.sendPedal({ seq: race.seq, tick, pedal })
      }
      timeline.advanceTo(tick + 1)
    }
    this.checkEvents()
  }

  checkEvents() {
    const race = this.race
    const s = race.timeline.state
    if (s.crashes > race.lastCrashes) {
      race.crash = { x: s.x, y: PLAYER_Y, time: 0, startedAt: performance.now() }
      this.onEvent(MP_EVENT.crash)
    }
    if (s.carsPassed > race.lastPassed) this.onEvent(MP_EVENT.pass)
    if (s.finished && !race.finishedNotified) {
      race.finishedNotified = true
      this.onEvent(MP_EVENT.finish)
    }
    race.lastCrashes = s.crashes
    race.lastPassed = s.carsPassed
  }

  /** The server's copy of our car. Replaces ours only if they disagree. */
  applyServerState({ state }) {
    const race = this.race
    if (!race || !state) return
    const timeline = race.timeline
    const ours = timeline.stateAt(state.tick)
    if (ours && statesMatch(ours, state)) return
    this.corrections++
    timeline.resetTo(state, Math.max(timeline.state.tick, state.tick))
    // Bumps only ever arrive this way (they are not predicted).
    if (timeline.state.bumps > race.lastBumps) this.onEvent(MP_EVENT.bump)
    race.lastBumps = timeline.state.bumps
    race.lastCrashes = timeline.state.crashes
    race.lastPassed = timeline.state.carsPassed
  }

  /** Positions of everyone, from the server. */
  applySnapshot(snapshot) {
    const race = this.race
    if (!race || snapshot.raceId !== race.raceId) return
    const now = performance.now()
    for (const p of snapshot.players) {
      if (p.id === race.selfId) continue
      const rival = race.rivals.get(p.id)
      if (rival) {
        Object.assign(rival, p, { receivedAt: now })
      } else {
        race.rivals.set(p.id, { ...p, drawX: p.x, receivedAt: now })
      }
    }
  }

  /** A rival's distance now, extrapolated from their last snapshot. */
  rivalDistance(rival) {
    if (rival.status !== 'racing') return rival.distance
    const elapsed = Math.min(0.25, (performance.now() - rival.receivedAt) / 1000)
    return Math.min(FINISH_UNITS, rival.distance + rival.speed * elapsed)
  }

  emitHud(force) {
    const now = performance.now()
    if (!force && now - this.lastHudAt < HUD_INTERVAL_MS) return
    this.lastHudAt = now
    const race = this.race
    if (!race) return
    const s = race.timeline.state
    // Live position while racing. Once over the line, the official place
    // comes from the server's leaderboard instead (null here).
    let place = null
    if (!s.finished) {
      place = 1
      for (const rival of race.rivals.values()) {
        if (rival.status === 'finished' || (rival.status === 'racing' && this.rivalDistance(rival) > s.distance)) place++
      }
    }
    this.onHud({
      distance: Math.floor(Math.min(s.distance, FINISH_UNITS) / RACE_RULES.unitsPerMeter),
      total: RACE_RULES.raceDistance,
      speed: Math.round((s.speed / RACE_RULES.unitsPerMeter) * 3.6),
      elapsed: Math.max(0, (this.serverNow() - race.startAt) / 1000),
      crashes: s.crashes,
      finished: s.finished,
      finishTime: s.finished ? s.finishTime : null,
      place,
      racers: race.entrants.size,
    })
  }

  // ------------------------------------------------------------- drawing

  render() {
    const ctx = this.ctx
    if (!ctx) return
    ctx.fillStyle = COLORS.background
    ctx.fillRect(0, 0, WORLD.width, WORLD.height)

    const race = this.race
    if (!race) {
      this.road.draw(ctx, 1)
      return
    }
    const s = race.timeline.state
    // Smooth motion between 60 Hz steps on faster screens.
    const fraction = s.finished ? 0 : Math.min(1, Math.max(0, (this.serverNow() - race.startAt) / STEP_MS - s.tick))
    const lead = s.speed * STEP * fraction
    const distance = s.distance + lead
    this.road.distance = distance
    this.road.prevDistance = distance
    this.road.draw(ctx, 1)
    this.drawFinishLine(ctx, distance)

    const enemyLead = lead * RACE_RULES.relativeSpeed
    const enemyTread = Math.floor((distance * (1 - ENEMY.relativeSpeed)) / TREAD_STEP)
    for (const e of s.enemies) {
      drawCar(
        ctx,
        ENEMY_MODELS[e.model % ENEMY_MODELS.length],
        ENEMY.colors[e.color % ENEMY.colors.length],
        laneX(e.lane),
        e.y + enemyLead,
        ENEMY.width,
        ENEMY.height,
        (enemyTread + e.id) % TREAD_FRAMES,
      )
    }

    this.drawRivals(ctx, distance)

    // Our car, blinking while it cannot crash after a hit.
    const tread = Math.floor(distance / TREAD_STEP) % TREAD_FRAMES
    const blink = s.ghost > 0 && Math.floor(s.ghost * 10) % 2 === 0
    ctx.save()
    if (blink) ctx.globalAlpha = 0.45
    const lean = this.reducedMotion || !s.sliding ? 0 : this.leanOf(s)
    if (lean) {
      const cy = PLAYER_Y + RACE_RULES.playerHeight / 2
      ctx.translate(s.x, cy)
      ctx.rotate((lean * MOTION.leanDegrees * Math.PI) / 180)
      ctx.translate(-s.x, -cy)
    }
    const self = race.entrants.get(race.selfId)
    drawRacer(ctx, self?.racer ?? getRacer(), s.x, PLAYER_Y, RACE_RULES.playerWidth, RACE_RULES.playerHeight, tread)
    if (s.pedal < 0 && s.stun === 0 && !s.finished) {
      drawBrakeLights(ctx, s.x, PLAYER_Y, RACE_RULES.playerWidth, RACE_RULES.playerHeight)
    }
    ctx.restore()

    if (race.crash) {
      const time = (performance.now() - race.crash.startedAt) / 1000
      if (time >= EFFECTS.crashDuration) race.crash = null
      else drawCrash(ctx, race.crash.x, race.crash.y, time / EFFECTS.crashDuration, time)
    }
  }

  leanOf(s) {
    const t = Math.min(1, s.slideTime / RACE_RULES.laneChangeDuration)
    return Math.sign(laneX(s.lane) - s.slideFromX) * Math.sin(Math.PI * t)
  }

  /** Checkered band across the road at the finish line, when in view. */
  drawFinishLine(ctx, distance) {
    const y = PLAYER_Y - (FINISH_UNITS - distance)
    if (y < -8 || y > WORLD.height) return
    const left = RACE_RULES.roadLeft
    const width = RACE_RULES.laneWidth * RACE_RULES.laneCount
    const cell = 5
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col * cell < width; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#ffffff' : COLORS.outline
        ctx.fillRect(left + col * cell, y + row * cell, cell, cell)
      }
    }
  }

  drawRivals(ctx, myDistance) {
    const race = this.race
    ctx.save()
    ctx.font = 'bold 6px Rubik, system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    for (const rival of race.rivals.values()) {
      if (rival.status === 'left') continue
      const entrant = race.entrants.get(rival.id)
      if (!entrant) continue
      // Ease toward the reported lane position to hide snapshot steps.
      rival.drawX += (rival.x - rival.drawX) * 0.35
      const offset = (this.rivalDistance(rival) - myDistance) * RACE_RULES.relativeSpeed
      const y = PLAYER_Y - offset
      const name = entrant.name.length > 10 ? `${entrant.name.slice(0, 9)}…` : entrant.name

      if (y < -RACE_RULES.playerHeight || y > WORLD.height) {
        // Off screen: a marker at the edge says who is ahead or behind.
        const ahead = y < 0
        const markerY = ahead ? 4 : WORLD.height - 4
        ctx.globalAlpha = 0.9
        ctx.fillStyle = entrant.racer.colors.body
        ctx.beginPath()
        ctx.moveTo(rival.drawX, ahead ? markerY - 3 : markerY + 3)
        ctx.lineTo(rival.drawX - 4, ahead ? markerY + 3 : markerY - 3)
        ctx.lineTo(rival.drawX + 4, ahead ? markerY + 3 : markerY - 3)
        ctx.closePath()
        ctx.fill()
        this.label(ctx, name, rival.drawX, ahead ? markerY + 10 : markerY - 6)
        continue
      }

      // Blink at 5 Hz while protected (visual only).
      const blink = rival.ghost && Math.floor(performance.now() / 100) % 2 === 0
      ctx.globalAlpha = blink ? PROTECTED_ALPHA : 1
      drawRacer(ctx, entrant.racer, rival.drawX, y, RACE_RULES.playerWidth, RACE_RULES.playerHeight, 0)
      ctx.globalAlpha = 1
      this.label(ctx, name, rival.drawX, y - 2)
    }
    ctx.restore()
  }

  label(ctx, text, x, y) {
    ctx.globalAlpha = 1
    ctx.lineWidth = 2
    ctx.strokeStyle = COLORS.outline
    ctx.strokeText(text, x, y)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(text, x, y)
  }
}
