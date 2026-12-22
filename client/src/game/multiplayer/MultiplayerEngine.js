import { COLORS, EFFECTS, ENEMY, MOTION, WORLD } from '../config/gameConfig.js'
import { getRacer } from '../config/racers.js'
import { Road } from '../entities/Road.js'
import { drawBrakeLights, drawBump, drawCrash, shakeOffset } from '../render/effects.js'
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
// Most bump bursts shown at once.
const MAX_BUMP_EFFECTS = 6
const LABEL_LINE = 7
// Half the width of an off-screen marker, with a little air.
const MARKER_HALF = 5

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
    this.view = null
    this.dial = null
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

  /** Hands the drawing to another renderer, as in GameEngine. */
  setView(view) {
    this.view = view
    this.render()
  }

  /**
   * The corner the speedometer covers, from the bottom left of the game:
   * its right and top edges in world units. Names keep out of it.
   */
  setDialArea(dial) {
    this.dial = dial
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
      // Rivals as placed on our road in the latest frame (placeRivals).
      placedRivals: [],
      crash: null,
      lastCrashes: timeline.state.crashes,
      lastBumps: timeline.state.bumps,
      // Our bump count as the last snapshot gave it (bursts come from snapshots).
      snapshotBumps: timeline.state.bumps,
      // Spark bursts: { a, b, startedAt }, a and b racer ids (b may be null).
      bumps: [],
      shakeAt: null,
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
    if (timeline.state.bumps > race.lastBumps) {
      this.onEvent(MP_EVENT.bump)
      if (!this.reducedMotion) race.shakeAt = performance.now()
    }
    race.lastBumps = timeline.state.bumps
    race.lastCrashes = timeline.state.crashes
    race.lastPassed = timeline.state.carsPassed
  }

  /** Positions of everyone, from the server. */
  applySnapshot(snapshot) {
    const race = this.race
    if (!race || snapshot.raceId !== race.raceId) return
    const now = performance.now()
    // Racers whose bump count went up since the last snapshot. A bump
    // always hits two cars, and the server reports both at once.
    const bumped = []
    for (const p of snapshot.players) {
      const bumps = p.bumps ?? 0
      if (p.id === race.selfId) {
        if (bumps > race.snapshotBumps) bumped.push(p.id)
        race.snapshotBumps = Math.max(race.snapshotBumps, bumps)
        continue
      }
      const rival = race.rivals.get(p.id)
      if (rival) {
        if (bumps > (rival.bumps ?? 0)) bumped.push(p.id)
        Object.assign(rival, p, { receivedAt: now })
      } else {
        race.rivals.set(p.id, { ...p, drawX: p.x, receivedAt: now })
      }
    }
    if (bumped.length > 0) this.addBumpEffects(bumped, now)
  }

  /**
   * Pairs bumped racers (each with the nearest other one bumped at the same
   * time) and starts a spark burst between each pair. The burst follows the
   * two cars, so it stays at the contact point as they move apart.
   */
  addBumpEffects(ids, now) {
    const race = this.race
    const distance = race.timeline.state.distance
    const left = ids.slice()
    while (left.length > 0) {
      const a = left.shift()
      const pa = this.racerScreenPos(a, distance)
      let best = -1
      let bestGap = Infinity
      for (let i = 0; i < left.length; i++) {
        const pb = this.racerScreenPos(left[i], distance)
        const gap = pa && pb ? Math.abs(pa.x - pb.x) + Math.abs(pa.y - pb.y) : Infinity
        if (gap < bestGap) {
          bestGap = gap
          best = i
        }
      }
      const b = best >= 0 ? left.splice(best, 1)[0] : null
      race.bumps.push({ a, b, startedAt: now })
      if (race.bumps.length > MAX_BUMP_EFFECTS) race.bumps.shift()
    }
  }

  /** Centre of a racer's car on screen, or null if unknown. */
  racerScreenPos(id, myDistance) {
    const race = this.race
    const centre = RACE_RULES.playerHeight / 2
    if (id === race.selfId) return { x: race.timeline.state.x, y: PLAYER_Y + centre }
    const rival = race.rivals.get(id)
    if (!rival) return null
    const offset = (this.rivalDistance(rival) - myDistance) * RACE_RULES.relativeSpeed
    return { x: rival.drawX, y: PLAYER_Y - offset + centre }
  }

  /**
   * Bump sparks. `at(x, y, draw)` lets the 3D view move each burst to
   * where that point of the road appears on screen.
   */
  drawBumps(ctx, distance, at = (x, y, draw) => draw()) {
    const race = this.race
    const now = performance.now()
    let kept = 0
    for (const fx of race.bumps) {
      const time = (now - fx.startedAt) / 1000
      if (time >= EFFECTS.bumpDuration) continue
      race.bumps[kept++] = fx
      const pa = this.racerScreenPos(fx.a, distance)
      if (!pa) continue
      const pb = fx.b ? this.racerScreenPos(fx.b, distance) : null
      // Between the two cars; alone, on the car itself.
      const x = pb ? (pa.x + pb.x) / 2 : pa.x
      const y = pb ? (pa.y + pb.y) / 2 : pa.y
      if (y < -20 || y > WORLD.height + 20) continue
      at(x, y, () => drawBump(ctx, x, y, time / EFFECTS.bumpDuration, time))
    }
    race.bumps.length = kept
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
    if (this.view) {
      this.view.render(this, 1, ctx)
      return
    }
    const shake = this.currentShake()
    if (!shake) {
      this.drawScene(ctx)
      return
    }
    ctx.save()
    ctx.translate(shake[0], shake[1])
    this.drawScene(ctx)
    ctx.restore()
  }

  /** Screen shake after our own bump, as [dx, dy], or null. */
  currentShake() {
    const race = this.race
    if (race?.shakeAt == null) return null
    const time = (performance.now() - race.shakeAt) / 1000
    if (time < EFFECTS.bumpShakeDuration) return shakeOffset(time, EFFECTS.bumpShakeAmplitude, EFFECTS.bumpShakeDuration)
    race.shakeAt = null
    return null
  }

  /** Our car's state and distance to draw now, or null outside a race. */
  raceFrame() {
    const race = this.race
    if (!race) return null
    const state = race.timeline.state
    // Smooth motion between 60 Hz steps on faster screens.
    const fraction = state.finished ? 0 : Math.min(1, Math.max(0, (this.serverNow() - race.startAt) / STEP_MS - state.tick))
    const lead = state.speed * STEP * fraction
    const distance = state.distance + lead
    this.road.distance = distance
    this.road.prevDistance = distance
    return { state, lead, distance }
  }

  /** The crash burst to draw now, or null. */
  crashFrame() {
    const { crash } = this.race
    if (!crash) return null
    const time = (performance.now() - crash.startedAt) / 1000
    if (time < EFFECTS.crashDuration) return { x: crash.x, y: crash.y, time, progress: time / EFFECTS.crashDuration }
    this.race.crash = null
    return null
  }

  /** Our car blinks while it cannot crash after a hit. */
  ownBlink(state) {
    return state.ghost > 0 && Math.floor(state.ghost * 10) % 2 === 0
  }

  showsBrakes(state) {
    return state.pedal < 0 && state.stun === 0 && !state.finished
  }

  drawScene(ctx) {
    ctx.fillStyle = COLORS.background
    ctx.fillRect(0, 0, WORLD.width, WORLD.height)

    const race = this.race
    const frame = this.raceFrame()
    this.road.draw(ctx, 1)
    if (!frame) return
    const { state: s, lead, distance } = frame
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

    const tread = Math.floor(distance / TREAD_STEP) % TREAD_FRAMES
    ctx.save()
    if (this.ownBlink(s)) ctx.globalAlpha = PROTECTED_ALPHA
    const lean = this.reducedMotion || !s.sliding ? 0 : this.leanOf(s)
    if (lean) {
      const cy = PLAYER_Y + RACE_RULES.playerHeight / 2
      ctx.translate(s.x, cy)
      ctx.rotate((lean * MOTION.leanDegrees * Math.PI) / 180)
      ctx.translate(-s.x, -cy)
    }
    const self = race.entrants.get(race.selfId)
    drawRacer(ctx, self?.racer ?? getRacer(), s.x, PLAYER_Y, RACE_RULES.playerWidth, RACE_RULES.playerHeight, tread)
    if (this.showsBrakes(s)) {
      drawBrakeLights(ctx, s.x, PLAYER_Y, RACE_RULES.playerWidth, RACE_RULES.playerHeight)
    }
    ctx.restore()

    this.drawBumps(ctx, distance)

    const crash = this.crashFrame()
    if (crash) drawCrash(ctx, crash.x, crash.y, crash.progress, crash.time)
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

/**
   * Works out where every rival is on our road. Call once per frame: it
   * also eases them toward their reported lane position.
   */
  placeRivals(myDistance) {
    const race = this.race
    const placed = race.placedRivals
    placed.length = 0
    for (const rival of race.rivals.values()) {
      if (rival.status === 'left') continue
      const entrant = race.entrants.get(rival.id)
      if (!entrant) continue
      // Ease toward the reported lane position to hide snapshot steps.
      rival.drawX += (rival.x - rival.drawX) * 0.35
      const distance = this.rivalDistance(rival)
      const y = PLAYER_Y - (distance - myDistance) * RACE_RULES.relativeSpeed
      placed.push({
        id: rival.id,
        racer: entrant.racer,
        name: entrant.name.length > 10 ? `${entrant.name.slice(0, 9)}…` : entrant.name,
        x: rival.drawX,
        y,
        distance,
        ahead: y < 0,
        offScreen: y < -RACE_RULES.playerHeight || y > WORLD.height,
        // Blink at 5 Hz while protected (visual only).
        blink: Boolean(rival.ghost) && Math.floor(performance.now() / 100) % 2 === 0,
      })
    }
    return placed
  }

  drawRivals(ctx, myDistance) {
    for (const rival of this.placeRivals(myDistance)) {
      if (rival.offScreen) continue
      ctx.save()
      if (rival.blink) ctx.globalAlpha = PROTECTED_ALPHA
      drawRacer(ctx, rival.racer, rival.x, rival.y, RACE_RULES.playerWidth, RACE_RULES.playerHeight, 0)
      ctx.restore()
    }
    this.drawRivalLabels(ctx, (rival) => {
      if (!rival.offScreen) return { x: rival.x, y: rival.y - 2 }
      return { x: rival.x, y: rival.ahead ? 4 : WORLD.height - 4 }
    })
  }

  /**
   * Names of the rivals last placed, and a marker at the edge for those off
   * screen, saying who is ahead or behind. `locate(rival)` gives where the
   * name (or the marker) goes. A name that would run into another one
   * (cars side by side) moves up a line; one that would be under the
   * speedometer moves to its right.
   */
  drawRivalLabels(ctx, locate) {
    ctx.save()
    ctx.font = 'bold 6px Rubik, system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    const names = []
    const { dial } = this
    // Text hangs up to 2 units below its baseline.
    const clearOfDial = (x, y, half) => (dial && y + 2 > dial.top ? Math.max(x, dial.right + half) : x)
    const nameAt = (rival, carX, top) => {
      const half = ctx.measureText(rival.name).width / 2 + 1
      const x = clearOfDial(carX, top, half)
      let y = top
      let hit
      // The small margin keeps rounding from counting a full line as a hit.
      const touches = (n) => Math.abs(n.x - x) < n.half + half && Math.abs(n.y - y) < LABEL_LINE - 0.1
      while ((hit = names.find(touches))) y = hit.y - LABEL_LINE
      names.push({ x, y, half })
      this.label(ctx, rival.name, x, y)
    }
    for (const rival of this.race.placedRivals) {
      const { x: carX, y } = locate(rival)
      if (!rival.offScreen) {
        nameAt(rival, carX, y)
        continue
      }
      const x = clearOfDial(carX, y, MARKER_HALF)
      const tip = rival.ahead ? -3 : 3
      ctx.globalAlpha = 0.9
      ctx.fillStyle = rival.racer.colors.body
      ctx.beginPath()
      ctx.moveTo(x, y + tip)
      ctx.lineTo(x - 4, y - tip)
      ctx.lineTo(x + 4, y - tip)
      ctx.closePath()
      ctx.fill()
      nameAt(rival, x, rival.ahead ? y + 10 : y - 6)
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
