import { app } from './app.js'
import { env } from './config/env.js'
import { connectDatabase, disconnectDatabase } from './db/connect.js'
import { logger } from './lib/logger.js'
import { sweepAllExpiredAttempts } from './services/attempt.service.js'

let server
let sweepTimer

async function start() {
  try {
    await connectDatabase()
  } catch (error) {
    logger.fatal({ err: error }, 'Unable to connect to MongoDB. Start MongoDB and retry.')
    process.exit(1)
  }

  server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, environment: env.NODE_ENV }, 'Sunrise CyberSec API listening')
  })

  sweepTimer = setInterval(async () => {
    try {
      const finalised = await sweepAllExpiredAttempts()
      if (finalised > 0) logger.info({ finalised }, 'Expired attempts auto-submitted')
    } catch (error) {
      logger.error({ err: error }, 'Attempt expiry sweep failed')
    }
  }, 60_000)
  sweepTimer.unref?.()

  const shutdown = async (signal) => {
    logger.info({ signal }, 'Shutting down')
    if (sweepTimer) clearInterval(sweepTimer)
    if (server) {
      await new Promise((resolve) => server.close(resolve))
    }
    await disconnectDatabase()
    process.exit(0)
  }

  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
  process.on('unhandledRejection', (reason) => {
    logger.fatal({ err: reason }, 'Unhandled rejection')
    shutdown('unhandledRejection')
  })
  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'Uncaught exception')
    shutdown('uncaughtException')
  })
}

start()
