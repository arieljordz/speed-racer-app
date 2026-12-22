import { describe, expect, it } from 'vitest'
import { DIFFICULTY, EFFECTS, ENEMY, PLAYER, ROAD, SCORE, SPEED_CONTROL, WORLD, laneCenterX } from '../config/gameConfig.js'
import { ENEMY_MODELS } from '../render/sprites.js'
import { formatRaceTime, ordinal, ROOM_CODE_PATTERN } from '../../components/multiplayer/format.js'
import { loadIdentity, MP_STORAGE_KEY, MP_TOKEN_KEY } from '../../services/multiplayerClient.js'
import { MultiplayerEngine } from './MultiplayerEngine.js'
import { PLAYER_Y, RACE_RULES, RacerTimeline, cloneRacerState, laneX } from './raceSim.js'

const STEP_MS = RACE_RULES.step * 1000

describe('race rules', () => {
  it('match the Classic game config', () => {
    expect(RACE_RULES).toMatchObject({
      worldHeight: WORLD.height,
      roadLeft: ROAD.left,
      laneWidth: ROAD.laneWidth,
      laneCount: ROAD.laneCount,
      playerWidth: PLAYER.width,
      playerHeight: PLAYER.height,
      playerBottomMargin: PLAYER.bottomMargin,
      startLane: PLAYER.startLane,
      laneChangeDuration: PLAYER.laneChangeDuration,
      playerInsetX: PLAYER.hitboxInsetX,
      playerInsetY: PLAYER.hitboxInsetY,
      enemyWidth: ENEMY.width,
      enemyHeight: ENEMY.height,
      enemyInsetX: ENEMY.hitboxInsetX,
      enemyInsetY: ENEMY.hitboxInsetY,
      relativeSpeed: ENEMY.relativeSpeed,
      minRowGap: ENEMY.minRowGap,
      firstRowGap: ENEMY.firstRowGap,
      enemyColorCount: ENEMY.colors.length,
      enemyModelCount: ENEMY_MODELS.length,
      startSpeed: DIFFICULTY.startSpeed,
      maxSpeed: DIFFICULTY.maxSpeed,
      rampDistance: DIFFICULTY.rampDistance,
      startGapTime: DIFFICULTY.startGapTime,
      minGapTime: DIFFICULTY.minGapTime,
      gapJitter: DIFFICULTY.gapJitter,
      doubleFromDistance: DIFFICULTY.doubleFromDistance,
      maxDoubleChance: DIFFICULTY.maxDoubleChance,
      unitsPerMeter: SCORE.unitsPerMeter,
      boostFactor: SPEED_CONTROL.boostFactor,
      brakeFactor: SPEED_CONTROL.brakeFactor,
      maxBoostSpeed: SPEED_CONTROL.maxBoostSpeed,
      boostTime: SPEED_CONTROL.boostTime,
      brakeTime: SPEED_CONTROL.brakeTime,
      releaseTime: SPEED_CONTROL.releaseTime,
    })
    for (let lane = 0; lane < 3; lane++) expect(laneX(lane)).toBe(laneCenterX(lane))
  })
})

/** An engine driven by a fake clock and frame callback. */
function makeEngine() {
  const clock = { now: 10_000 }
  const sent = []
  const frames = []
  const events = []
  const engine = new MultiplayerEngine({
    serverNow: () => clock.now,
    sendInput: (input) => sent.push(input),
    sendPedal: (pedal) => sent.push(pedal),
    onEvent: (type) => events.push(type),
    requestFrame: (cb) => frames.push(cb),
    cancelFrame: () => {},
  })
  const info = { raceId: 'r1', seed: 77, startAt: 10_000, entrants: [{ id: 'me', name: 'Me', racerId: 'classic' }, { id: 'rival', name: 'Rival', racerId: 'coupe' }] }
  const runFrame = () => frames.shift()?.(0)
  return { engine, clock, sent, events, info, runFrame }
}

describe('MultiplayerEngine', () => {
  it('follows the server clock and sends inputs stamped with their tick', () => {
    const { engine, clock, sent, events, info, runFrame } = makeEngine()
    engine.startRace(info, 'me')
    clock.now += STEP_MS * 30
    runFrame()
    expect(engine.race.timeline.state.tick).toBe(30)

    engine.input.press('right', 'keyboard')
    engine.input.release('right', 'keyboard')
    clock.now += STEP_MS * 2
    runFrame()
    expect(sent).toEqual([{ seq: 1, tick: 30, dir: 1 }])
    // First in the room starts in the left lane, so this moved to lane 1.
    expect(engine.race.timeline.state.lane).toBe(1)
    expect(events).toContain('move')
  })

  it('starts in the lane the server gives, else by room order', () => {
    const { engine, info } = makeEngine()
    engine.startRace(info, 'rival')
    expect(engine.race.timeline.state.lane).toBe(1)
    expect(engine.race.timeline.state.x).toBe(laneX(1))

    const other = makeEngine()
    const lanes = { ...info, raceId: 'r2', entrants: info.entrants.map((e, i) => ({ ...e, lane: 2 - i })) }
    other.engine.startRace(lanes, 'me')
    expect(other.engine.race.timeline.state.lane).toBe(2)
  })

  it('shows a spark burst between each pair of bumped racers', () => {
    const { engine, info } = makeEngine()
    const three = { ...info, entrants: [...info.entrants, { id: 'third', name: 'Third', racerId: 'veteran' }] }
    engine.startRace(three, 'me')
    const player = (id, x, distance, bumps = 0) => ({ id, tick: 1, lane: 0, x, distance, speed: 0, ghost: false, bumps, status: 'racing' })
    const snapshot = (players) => engine.applySnapshot({ raceId: 'r1', players })

    // The first snapshot only sets each rival's count: no burst.
    snapshot([player('me', laneX(0), 0, 0), player('rival', laneX(1), 0, 2), player('third', laneX(3), 400, 0)])
    expect(engine.race.bumps).toEqual([])

    // We bump the rival beside us.
    snapshot([player('me', laneX(0), 0, 1), player('rival', laneX(1), 0, 3), player('third', laneX(3), 400, 0)])
    expect(engine.race.bumps.map(({ a, b }) => [a, b])).toEqual([['me', 'rival']])

    // Two rivals bump each other; nothing new for us.
    snapshot([player('me', laneX(0), 0, 1), player('rival', laneX(1), 0, 4), player('third', laneX(3), 400, 1)])
    expect(engine.race.bumps.map(({ a, b }) => [a, b])).toEqual([['me', 'rival'], ['rival', 'third']])
  })

  it('removes bursts once they have played', () => {
    const { engine, info } = makeEngine()
    engine.startRace(info, 'me')
    engine.race.bumps.push({ a: 'me', b: null, startedAt: performance.now() - (EFFECTS.bumpDuration + 0.1) * 1000 })
    const ctx = new Proxy({}, { get: (target, key) => (key in target ? target[key] : () => {}), set: (target, key, value) => ((target[key] = value), true) })
    engine.drawBumps(ctx, 0)
    expect(engine.race.bumps).toEqual([])
  })

  it('hands the drawing to a view, and takes it back', () => {
    const { engine, info } = makeEngine()
    const ctx = {}
    engine.ctx = ctx
    engine.startRace(info, 'me')
    const calls = []
    engine.setView({ render: (...args) => calls.push(args) })
    expect(calls).toEqual([[engine, 1, ctx]])
  })

  it('places rivals on our road by their distance ahead or behind', () => {
    const { engine, info } = makeEngine()
    const others = ['near', 'far', 'gone'].map((id) => ({ id, name: 'A very long name', racerId: 'coupe' }))
    engine.startRace({ ...info, entrants: [info.entrants[0], ...others] }, 'me')
    const player = (id, distance, status = 'racing') => ({ id, tick: 1, lane: 1, x: laneX(1), distance, speed: 0, ghost: false, bumps: 0, status })
    engine.applySnapshot({ raceId: 'r1', players: [player('near', 1040), player('far', 5000), player('gone', 1000, 'left')] })

    const [near, far, ...rest] = engine.placeRivals(1000)
    expect(rest).toEqual([])
    expect(near).toMatchObject({ id: 'near', name: 'A very lo…', x: laneX(1), offScreen: false, blink: false })
    expect(near.y).toBeCloseTo(PLAYER_Y - 40 * RACE_RULES.relativeSpeed)
    expect(far).toMatchObject({ id: 'far', offScreen: true, ahead: true })
  })

  it('notes when a rival crashes, but not crashes from before we knew them', () => {
    const { engine, info } = makeEngine()
    engine.startRace(info, 'me')
    const snapshot = (crashes) =>
      engine.applySnapshot({ raceId: 'r1', players: [{ id: 'rival', tick: 1, lane: 1, x: laneX(1), distance: 0, speed: 0, ghost: false, crashes, bumps: 0, status: 'racing' }] })
    snapshot(2)
    expect(engine.placeRivals(0)[0].crashedAt).toBeNull()
    snapshot(3)
    const { crashedAt } = engine.placeRivals(0)[0]
    expect(crashedAt).toEqual(expect.any(Number))
    snapshot(3)
    expect(engine.placeRivals(0)[0].crashedAt).toBe(crashedAt)
  })

  it('moves a name up one line when cars are side by side', () => {
    const { engine, info } = makeEngine()
    engine.startRace(info, 'me')
    const rival = (id, x, y) => ({ id, name: id, x, y, offScreen: false })
    engine.race.placedRivals.push(rival('a', 50, 100), rival('b', 70, 99.6), rival('c', 150, 100))
    const drawn = {}
    const ctx = { save() {}, restore() {}, strokeText() {}, measureText: () => ({ width: 30 }), fillText: (text, x, y) => (drawn[text] = y) }
    engine.drawRivalLabels(ctx, ({ x, y }) => ({ x, y }))
    expect(drawn).toEqual({ a: 100, b: 93, c: 100 })
  })

  it('keeps names and markers out from under the speedometer', () => {
    const { engine, info } = makeEngine()
    engine.startRace(info, 'me')
    engine.setDialArea({ right: 50, top: 300 })
    const racer = { colors: { body: '#fff' } }
    const rival = (id, x, y, offScreen) => ({ id, name: id, racer, x, y, offScreen, ahead: false })
    // Behind on the left, behind on the right, and on the road above the dial.
    engine.race.placedRivals.push(rival('left', 20, 316, true), rival('right', 150, 316, true), rival('road', 20, 200, false))
    const drawn = {}
    const markers = []
    const nothing = () => {}
    const ctx = { save: nothing, restore: nothing, strokeText: nothing, beginPath: nothing, lineTo: nothing, closePath: nothing, fill: nothing }
    ctx.measureText = () => ({ width: 30 })
    ctx.moveTo = (x) => markers.push(x)
    ctx.fillText = (text, x) => (drawn[text] = x)
    engine.drawRivalLabels(ctx, ({ x, y }) => ({ x, y }))
    expect(drawn).toEqual({ left: 66, right: 150, road: 20 })
    expect(markers).toEqual([55, 150])
  })

  it('shakes the screen when we are bumped, unless motion is reduced', () => {
    const bumpedState = () => {
      const server = new RacerTimeline(77, { lane: 0 })
      server.advanceTo(60)
      server.addBump(60)
      server.advanceTo(100)
      return cloneRacerState(server.state)
    }
    const shaking = makeEngine()
    shaking.engine.startRace(shaking.info, 'me')
    shaking.engine.applyServerState({ state: bumpedState() })
    expect(shaking.engine.race.shakeAt).not.toBeNull()

    const calm = makeEngine()
    calm.engine.setReducedMotion(true)
    calm.engine.startRace(calm.info, 'me')
    calm.engine.applyServerState({ state: bumpedState() })
    expect(calm.engine.race.shakeAt).toBeNull()
    expect(calm.events).toContain('bump')
  })

  it('plays a bump when the server re-syncs it, without predicting one', () => {
    const { engine, clock, events, info, runFrame } = makeEngine()
    engine.startRace(info, 'me')
    clock.now += STEP_MS * 120
    runFrame()
    expect(events).not.toContain('bump')

    const server = new RacerTimeline(77, { lane: 0 })
    server.advanceTo(60)
    server.addBump(60)
    server.advanceTo(100)
    engine.applyServerState({ state: cloneRacerState(server.state) })
    expect(engine.corrections).toBe(1)
    expect(engine.race.timeline.state.bumps).toBe(1)
    expect(engine.race.timeline.state.ghost).toBeGreaterThan(0)
    expect(events.filter((e) => e === 'bump')).toHaveLength(1)

    // The same state again is not a second bump.
    engine.applyServerState({ state: cloneRacerState(server.state) })
    expect(events.filter((e) => e === 'bump')).toHaveLength(1)
  })

  it('sends pedal changes only when they change, and predicts the speed', () => {
    const { engine, clock, sent, info, runFrame } = makeEngine()
    engine.startRace(info, 'me')
    clock.now += STEP_MS * 10
    runFrame()
    engine.input.press('gas', 'keyboard')
    clock.now += STEP_MS * 70
    runFrame()
    expect(sent).toEqual([{ seq: 1, tick: 10, pedal: 1 }])
    const s = engine.race.timeline.state
    expect(s.factor).toBeCloseTo(SPEED_CONTROL.boostFactor, 5)
    expect(s.speed).toBeGreaterThan(DIFFICULTY.startSpeed * 1.3)

    engine.input.press('brake', 'keyboard')
    clock.now += STEP_MS
    runFrame()
    engine.input.releaseAll()
    clock.now += STEP_MS
    runFrame()
    expect(sent.slice(1)).toEqual([
      { seq: 2, tick: 80, pedal: -1 },
      { seq: 3, tick: 81, pedal: 0 },
    ])
  })

  it('ignores input before the start', () => {
    const { engine, clock, sent, info, runFrame } = makeEngine()
    info.startAt = 13_000
    engine.startRace(info, 'me')
    engine.input.press('right', 'keyboard')
    clock.now += 500
    runFrame()
    expect(sent).toEqual([])
  })

  it('keeps its prediction when the server agrees, and takes the server’s when not', () => {
    const { engine, clock, info, runFrame } = makeEngine()
    engine.startRace(info, 'me')
    clock.now += STEP_MS * 120
    runFrame()

    // 'me' is first in the room, so it starts in the left lane.
    expect(engine.race.timeline.state.lane).toBe(0)
    const server = new RacerTimeline(77, { lane: 0 })
    server.advanceTo(100)
    engine.applyServerState({ state: cloneRacerState(server.state) })
    expect(engine.corrections).toBe(0)

    // The server says we moved right at tick 90 (e.g. an input we lost).
    const other = new RacerTimeline(77, { lane: 0 })
    other.addInput(90, 1, 1)
    other.advanceTo(100)
    engine.applyServerState({ state: cloneRacerState(other.state) })
    expect(engine.corrections).toBe(1)
    expect(engine.race.timeline.state.tick).toBe(120)
    expect(engine.race.timeline.state.lane).toBe(1)
  })

  it('rejoins a race from the server’s copy of the car', () => {
    const { engine, clock, info, runFrame } = makeEngine()
    const server = new RacerTimeline(77)
    server.addInput(10, 1, 1)
    server.advanceTo(200)
    clock.now += STEP_MS * 210
    engine.startRace({ ...info, own: { ackSeq: 1, state: cloneRacerState(server.state) } }, 'me')
    runFrame()
    expect(engine.race.timeline.state.lane).toBe(2)
    expect(engine.race.timeline.state.tick).toBe(210)
    expect(engine.race.seq).toBe(1)
  })

  it('reports a live position from rival snapshots', () => {
    const { engine, clock, info, runFrame } = makeEngine()
    const huds = []
    engine.setHandlers({ onHud: (h) => huds.push(h) })
    engine.startRace(info, 'me')
    clock.now += STEP_MS * 60
    engine.applySnapshot({ raceId: 'r1', tick: 60, players: [{ id: 'rival', tick: 60, lane: 0, x: 50, distance: 1e5, speed: 0, status: 'racing' }] })
    runFrame()
    expect(huds.at(-1)).toMatchObject({ place: 2, racers: 2, finished: false })
  })
})

describe('multiplayer helpers', () => {
  it('formats times and places', () => {
    expect(formatRaceTime(71.234)).toBe('1:11.23')
    expect(formatRaceTime(null)).toBe('--')
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd'])
  })

  it('accepts only server-style room codes', () => {
    expect(ROOM_CODE_PATTERN.test('ABC234')).toBe(true)
    expect(ROOM_CODE_PATTERN.test('ABCL23')).toBe(false)
    expect(ROOM_CODE_PATTERN.test('abc234')).toBe(false)
  })

  it('keeps a valid identity and replaces a corrupt one', () => {
    const memory = () => {
      const store = new Map()
      return { store, getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
    }
    const stores = { local: memory(), session: memory() }
    const first = loadIdentity(stores)
    expect(first.token).toMatch(/^[0-9a-f]{48}$/)
    expect(loadIdentity(stores).token).toBe(first.token)

    // Another tab: same name, its own token.
    stores.local.store.set(MP_STORAGE_KEY, JSON.stringify({ name: 'Ana' }))
    const otherTab = loadIdentity({ local: stores.local, session: memory() })
    expect(otherTab).toMatchObject({ name: 'Ana' })
    expect(otherTab.token).not.toBe(first.token)

    stores.session.store.set(MP_TOKEN_KEY, 'bad')
    stores.local.store.set(MP_STORAGE_KEY, '{"name":"<b>"}')
    const fresh = loadIdentity(stores)
    expect(fresh.token).not.toBe('bad')
    expect(fresh.name).toBe('')
    const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(loadIdentity({ local: blocked, session: blocked }).token).toHaveLength(48)
  })
})
