import { FINISH_UNITS, RACE_RULES, RacerTimeline } from './raceSim.js'

const STEP_MS = RACE_RULES.step * 1000
// A client's clock may run slightly ahead of ours; inputs stamped further
// ahead than this are treated as made now.
const FUTURE_TOLERANCE_TICKS = 6

const meters = (units) => Math.floor(Math.min(units, FINISH_UNITS) / RACE_RULES.unitsPerMeter)

/**
 * One race, run by the server. Every racer has their own simulation
 * (same seed, so the same traffic); the only thing clients can send is a
 * lane change, so positions, crashes, finishes and rankings are all
 * decided here.
 *
 * Time is passed in (`now`, milliseconds), so tests can run a race
 * instantly. The race tick is derived from the start time, never counted,
 * so a late timer cannot slow the race down.
 */
export class RaceSession {
  /**
   * @param {{
   *   raceId: string, seed: number, startAt: number,
   *   entrants: { id: string, name: string, racerId: string, userId?: string | null }[],
   *   finishWindowMs: number, maxRaceMs: number,
   * }} options
   */
  constructor({ raceId, seed, startAt, entrants, finishWindowMs, maxRaceMs }) {
    this.raceId = raceId
    this.seed = seed
    this.startAt = startAt
    this.finishWindowMs = finishWindowMs
    this.maxRaceMs = maxRaceMs
    this.firstFinishAt = null
    this.endedAt = null
    this.racers = new Map(
      entrants.map((e) => [
        e.id,
        {
          id: e.id,
          name: e.name,
          racerId: e.racerId,
          userId: e.userId ?? null,
          timeline: new RacerTimeline(seed),
          // racing | finished | left
          status: 'racing',
          finishTime: null,
          ackSeq: -1,
          lastTick: -1,
          lastPedalTick: -1,
        },
      ]),
    )
  }

  get ended() {
    return this.endedAt !== null
  }

  currentTick(now) {
    // The epsilon stops float error (30 x 16.67 ms = 29.9999 ticks) losing a tick.
    return Math.max(0, Math.floor((now - this.startAt) / STEP_MS + 1e-6))
  }

  has(id) {
    return this.racers.has(id)
  }

  /**
   * Advances every racer to the current tick. Returns the racers who
   * crossed the line since the last update, in crossing order.
   */
  update(now) {
    if (this.ended || now < this.startAt) return []
    const tick = this.currentTick(now)
    const finished = []
    for (const racer of this.racers.values()) {
      if (racer.status === 'left') continue
      racer.timeline.advanceTo(tick)
      if (racer.status === 'racing' && racer.timeline.state.finished) {
        racer.status = 'finished'
        racer.finishTime = racer.timeline.state.finishTime
        finished.push(racer)
      }
    }
    if (finished.length > 0 && this.firstFinishAt === null) this.firstFinishAt = now
    finished.sort((a, b) => a.finishTime - b.finishTime)
    return finished
  }

  /**
   * A lane change from a player. Only their own car, only while racing,
   * at most one move per tick, and never further back than the rewind
   * window allows.
   * @returns {string | null} an error code, or null when accepted
   */
  handleInput(id, { seq, tick, dir }, now) {
    const racer = this.racers.get(id)
    if (!racer) return 'not_in_race'
    if (this.ended) return 'race_over'
    if (racer.status !== 'racing') return 'not_racing'
    if (now < this.startAt) return 'not_started'
    if (seq <= racer.ackSeq) return 'duplicate'

    const serverTick = this.currentTick(now)
    racer.timeline.advanceTo(serverTick)
    if (racer.timeline.state.finished) return 'not_racing'

    let at = tick > serverTick + FUTURE_TOLERANCE_TICKS ? serverTick : tick
    if (at <= racer.lastTick) at = racer.lastTick + 1
    racer.lastTick = racer.timeline.addInput(at, dir, seq)
    racer.ackSeq = seq
    return null
  }

  /**
   * A pedal change ({ seq, tick, pedal }), applied at its tick like a lane
   * change. Changes keep their order: none lands before an earlier one.
   * Returns an error code or null.
   */
  handlePedal(id, { seq, tick, pedal }, now) {
    const racer = this.racers.get(id)
    if (!racer) return 'not_in_race'
    if (this.ended) return 'race_over'
    if (racer.status !== 'racing') return 'not_racing'
    if (now < this.startAt) return 'not_started'
    if (seq <= racer.ackSeq) return 'duplicate'

    const serverTick = this.currentTick(now)
    racer.timeline.advanceTo(serverTick)
    if (racer.timeline.state.finished) return 'not_racing'

    let at = tick > serverTick + FUTURE_TOLERANCE_TICKS ? serverTick : tick
    if (at < racer.lastPedalTick) at = racer.lastPedalTick
    racer.lastPedalTick = racer.timeline.addPedal(at, pedal, seq)
    racer.ackSeq = seq
    return null
  }

  /** The player left the race: their car stops and they are ranked last. */
  markLeft(id) {
    const racer = this.racers.get(id)
    if (racer && racer.status === 'racing') racer.status = 'left'
  }

  /** Reason the race should end now, or null. */
  endReason(now) {
    if (this.ended) return null
    const active = [...this.racers.values()].filter((r) => r.status !== 'left')
    if (active.length === 0) return 'abandoned'
    if (active.every((r) => r.status === 'finished')) return 'finished'
    if (this.firstFinishAt !== null && now - this.firstFinishAt >= this.finishWindowMs) return 'finished'
    if (now - this.startAt >= this.maxRaceMs) return 'time_limit'
    return null
  }

  end(now) {
    if (this.endedAt === null) this.endedAt = now
    return this.rankings()
  }

  /** Where everyone stands: finishers by time, then by distance, leavers last. */
  rankings() {
    const order = { finished: 0, racing: 1, left: 2 }
    const list = [...this.racers.values()].map((r) => {
      const s = r.timeline.state
      return {
        id: r.id,
        name: r.name,
        racerId: r.racerId,
        userId: r.userId,
        status: r.status === 'racing' ? (this.ended ? 'dnf' : 'racing') : r.status,
        finishTime: r.finishTime === null ? null : Math.round(r.finishTime * 1000) / 1000,
        distance: meters(s.distance),
        rawDistance: s.distance,
        crashes: s.crashes,
        carsPassed: s.carsPassed,
        sortKey: order[r.status],
      }
    })
    list.sort((a, b) => {
      if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey
      if (a.sortKey === 0) return a.finishTime - b.finishTime
      return b.rawDistance - a.rawDistance
    })
    return list.map(({ sortKey: _sortKey, rawDistance: _rawDistance, ...entry }, i) => ({ ...entry, place: i + 1 }))
  }

  /** Positions of every car, sent to the whole room many times a second. */
  snapshot(now) {
    const players = []
    for (const r of this.racers.values()) {
      const s = r.timeline.state
      players.push({
        id: r.id,
        tick: s.tick,
        lane: s.lane,
        x: Math.round(s.x * 100) / 100,
        distance: Math.round(s.distance * 100) / 100,
        speed: Math.round(s.speed * 100) / 100,
        stunned: s.stun > 0,
        ghost: s.ghost > 0,
        crashes: s.crashes,
        status: r.status,
      })
    }
    return { raceId: this.raceId, tick: this.currentTick(now), players }
  }

  /** The full state of one player's own car, so their client can re-sync. */
  ownState(id) {
    const racer = this.racers.get(id)
    if (!racer) return null
    return { raceId: this.raceId, ackSeq: racer.ackSeq, state: racer.timeline.state }
  }
}
