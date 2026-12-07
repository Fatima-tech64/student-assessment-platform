import 'dotenv/config'
import { MongoMemoryServer } from 'mongodb-memory-server'

async function start() {
  const mongo = await MongoMemoryServer.create()
  process.env.MONGODB_URI = mongo.getUri('sunrise_assessment')
  if (process.env.DEMO_MODE === undefined) process.env.DEMO_MODE = 'true'

  const { connectDatabase, disconnectDatabase } = await import('./db/connect.js')
  const { logger } = await import('./lib/logger.js')
  const { app } = await import('./app.js')
  const { env } = await import('./config/env.js')
  const { seedDemoData } = await import('./services/demo-seed.service.js')
  const { sweepAllExpiredAttempts } = await import('./services/attempt.service.js')

  await connectDatabase()
  const { institute, users } = await seedDemoData()
  logger.info({ code: institute.code }, 'In-memory demo database seeded')
  logger.info({ users: users.map((user) => user.email), demoMode: env.demoMode }, 'Demo users ready')

  const server = app.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, database: 'in-memory', demoMode: env.demoMode },
      'Sunrise CyberSec API (memory database) listening',
    )
  })

  const sweepTimer = setInterval(async () => {
    try {
      const finalised = await sweepAllExpiredAttempts()
      if (finalised > 0) logger.info({ finalised }, 'Expired attempts auto-submitted')
    } catch (error) {
      logger.error({ err: error }, 'Attempt expiry sweep failed')
    }
  }, 60_000)
  sweepTimer.unref?.()

  const shutdown = async (signal) => {
    logger.info({ signal }, 'Shutting down memory API')
    clearInterval(sweepTimer)
    if (server) await new Promise((resolve) => server.close(resolve))
    await disconnectDatabase()
    await mongo.stop()
    process.exit(0)
  }

  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

start().catch((error) => {
  console.error(error)
  process.exit(1)
})
