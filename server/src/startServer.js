import mongoose from 'mongoose'
import { createApp } from './app.js'
import { loadConfig } from './config/env.js'

/** Connects to MongoDB and starts listening. Returns a function that stops both. */
export async function startServer(config = loadConfig()) {
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10_000 })
  // Make sure unique indexes exist before accepting sign-ups.
  await mongoose.connection.syncIndexes()

  const app = createApp(config)
  const server = await new Promise((resolve) => {
    const listening = app.listen(config.port, () => resolve(listening))
  })
  console.log(`Retro Racing API listening on port ${config.port} (${config.nodeEnv})`)

  return async function stop() {
    await new Promise((resolve) => server.close(resolve))
    await mongoose.disconnect()
  }
}
