// Entry point: npm start / npm run dev.
import { startServer } from './startServer.js'

// Anything unexpected: log it and exit, so the host restarts a clean process.
for (const event of ['unhandledRejection', 'uncaughtException']) {
  process.on(event, (error) => {
    console.error(`${event}:`, error)
    process.exit(1)
  })
}

try {
  const stop = await startServer()
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => {
      await stop()
      process.exit(0)
    })
  }
} catch (error) {
  console.error(error.message)
  process.exit(1)
}
