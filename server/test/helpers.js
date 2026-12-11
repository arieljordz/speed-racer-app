import { MongoMemoryServer } from 'mongodb-memory-server'
import mongoose from 'mongoose'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { createApp } from '../src/app.js'
import { loadConfig } from '../src/config/env.js'
import { expectedDuration } from '../src/services/scoreValidation.js'

export const TEST_ORIGIN = 'http://localhost:5173'

export function testConfig(overrides = {}) {
  const config = loadConfig({
    NODE_ENV: 'test',
    MONGODB_URI: 'mongodb://unused',
    JWT_SECRET: 'test-secret-that-is-long-enough-0123456789',
    CORS_ORIGINS: TEST_ORIGIN,
    RATE_LIMIT_AUTH: '1000',
    RATE_LIMIT_SCORES: '1000',
    RATE_LIMIT_READS: '1000',
  })
  return { ...config, ...overrides }
}

/** Starts an in-memory MongoDB for the test file and clears it between tests. */
export function useTestDatabase() {
  let mongo
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create()
    await mongoose.connect(mongo.getUri('retro-racing-test'))
    await mongoose.connection.syncIndexes()
  }, 120_000)

  afterEach(async () => {
    const collections = await mongoose.connection.db.collections()
    await Promise.all(collections.map((c) => c.deleteMany({})))
  })

  afterAll(async () => {
    await mongoose.disconnect()
    await mongo?.stop()
  })
}

export function createTestApp(overrides) {
  return createApp(testConfig(overrides))
}

/** A run the real game could produce: score and duration match the rules. */
export function plausibleRun(distance = 500, carsPassed = 3) {
  return {
    score: distance + carsPassed * 10,
    distance,
    carsPassed,
    duration: Math.round(expectedDuration(distance) * 10) / 10,
    gameMode: 'classic',
  }
}

let counter = 0
export function newUser(overrides = {}) {
  counter++
  return { username: `racer_${counter}`, email: `racer${counter}@example.com`, password: 'correct-horse-1', ...overrides }
}
