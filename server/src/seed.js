import { env } from './config/env.js'
import { connectDatabase, disconnectDatabase } from './db/connect.js'
import { logger } from './lib/logger.js'
import { seedDemoData } from './services/demo-seed.service.js'

async function run() {
  if (env.isProduction && process.env.SEED_ALLOW_PRODUCTION !== 'true') {
    logger.error('Refusing to seed production without SEED_ALLOW_PRODUCTION=true')
    process.exitCode = 1
    return
  }

  try {
    await connectDatabase()
    const { institute, users } = await seedDemoData()
    logger.info({ id: institute.id, code: institute.code }, 'Institute seeded')
    users.forEach((user) => logger.info({ id: user.id, email: user.email, role: user.role }, 'User seeded'))
  } catch (error) {
    logger.fatal({ err: error }, 'Seed failed')
    process.exitCode = 1
  } finally {
    await disconnectDatabase()
  }
}

run()
