import mongoose from 'mongoose'
import { createApp } from './app.js'
import './models/Player.js'
import './models/Race.js'
import './models/Score.js'
import './models/User.js'
import { loadConfig } from './config/env.js'
import { hasClientBuild } from './middleware/clientApp.js'
import { attachMultiplayer } from './realtime/MultiplayerServer.js'

/**
 * Connects to MongoDB and starts listening, with real-time multiplayer
 * (Socket.IO) on the same port. Returns a function that stops everything.
 */
export async function startServer(config = loadConfig()) {
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10_000 })
  // Make sure unique indexes exist before accepting sign-ups. Creates
  // missing indexes only; never drops indexes added by hand in Atlas.
  await Promise.all(Object.values(mongoose.models).map((model) => model.createIndexes()))

  const app = createApp(config)
  const server = await new Promise((resolve) => {
    const listening = app.listen(config.port, () => resolve(listening))
  })
  const multiplayer = attachMultiplayer(server, config)
  const serving = hasClientBuild(config.clientDir) ? 'API and game' : 'API'
  console.log(`Speed Racer ${serving} listening on port ${config.port} (${config.nodeEnv})`)

  return async function stop() {
    await multiplayer.close()
    await new Promise((resolve) => server.close(resolve))
    await mongoose.disconnect()
  }
}
