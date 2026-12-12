import mongoose from 'mongoose'
import { RACE_RULES } from '../race/raceSim.js'
import { Player } from '../models/Player.js'
import { Race } from '../models/Race.js'

/**
 * Saves a finished race and updates signed-in players' multiplayer stats.
 * Positions during the race are never stored. Skipped (not an error) when
 * the database is unavailable: racing never depends on it.
 */
export async function saveRaceResults({ race, room, rankings, results, startTime }) {
  if (mongoose.connection.readyState !== 1) return
  const counted = rankings.filter((r) => r.status !== 'left' || r.distance > 0)
  if (counted.length === 0) return

  await Race.create({
    raceId: race.raceId,
    roomCode: room.code,
    isPublic: room.isPublic,
    seed: race.seed,
    raceDistance: RACE_RULES.raceDistance,
    startTime: startTime ?? new Date(race.startAt),
    endTime: new Date(),
    winner: results.winner ? { playerId: results.winner.id, name: results.winner.name } : undefined,
    rankings: rankings.map((r) => ({
      playerId: r.id,
      userId: r.userId && mongoose.isValidObjectId(r.userId) ? r.userId : null,
      name: r.name,
      racerId: r.racerId,
      place: r.place,
      status: r.status === 'racing' ? 'dnf' : r.status,
      finishTime: r.finishTime,
      distance: r.distance,
      crashes: r.crashes,
      carsPassed: r.carsPassed,
    })),
    status: results.reason === 'abandoned' ? 'abandoned' : 'finished',
  })

  // A race with one racer is practice: saved, but it does not count.
  if (rankings.length < 2) return
  await Promise.all(
    rankings
      .filter((r) => r.userId && mongoose.isValidObjectId(r.userId))
      .map(async (r) => {
        await Player.updateOne(
          { userId: r.userId },
          {
            $setOnInsert: { userId: r.userId },
            $inc: {
              'multiplayer.races': 1,
              'multiplayer.wins': r.place === 1 && r.status === 'finished' ? 1 : 0,
              'multiplayer.podiums': r.place <= 3 && r.status === 'finished' ? 1 : 0,
            },
          },
          { upsert: true },
        )
        if (r.status === 'finished' && r.finishTime !== null) {
          await Player.updateOne(
            { userId: r.userId, $or: [{ 'multiplayer.bestTime': null }, { 'multiplayer.bestTime': { $gt: r.finishTime } }] },
            { $set: { 'multiplayer.bestTime': r.finishTime } },
          )
        }
      }),
  )
}
