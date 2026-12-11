// Local development without MongoDB Atlas: starts a throwaway in-memory
// MongoDB and runs the API against it. Data is lost when it stops.
// Usage: npm run dev:memory
import { MongoMemoryServer } from 'mongodb-memory-server'
import { loadConfig } from './config/env.js'
import { startServer } from './startServer.js'

const mongo = await MongoMemoryServer.create()
const config = loadConfig({ ...process.env, MONGODB_URI: mongo.getUri('retro-racing') })
const stop = await startServer(config)
console.log('Using an in-memory MongoDB: data is not saved between runs.')

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await stop()
    await mongo.stop()
    process.exit(0)
  })
}
