// Entry point: npm start / npm run dev.
import { startServer } from './startServer.js'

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
