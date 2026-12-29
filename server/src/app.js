import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { createClientApp, hasClientBuild } from './middleware/clientApp.js'
import { errorHandler, notFound } from './middleware/errors.js'
import { createApiRouter } from './routes/index.js'

/** Builds the Express app. Kept separate from server.js so tests can use it. */
export function createApp(config) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', config.trustProxy)

  // The game itself, when there is a build to serve. It comes first so page
  // and file requests skip the API's CORS check, headers and rate limits.
  if (hasClientBuild(config.clientDir)) app.use(createClientApp(config.clientDir))

  app.use(helmet())
  app.use(
    cors({
      // Only the known frontend origins may call the API from a browser.
      origin: (origin, callback) => callback(null, !origin || config.corsOrigins.includes(origin)),
      methods: ['GET', 'POST', 'PATCH'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      maxAge: 600,
    }),
  )
  app.use(express.json({ limit: '10kb' }))

  app.use('/api', createApiRouter(config))
  app.use(notFound)
  app.use(errorHandler)
  return app
}
