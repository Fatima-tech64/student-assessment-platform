import { Router } from 'express'
import { adminRouter } from './admin.routes.js'
import { authRouter } from './auth.routes.js'
import { healthRouter } from './health.routes.js'
import { instituteRouter } from './institute.routes.js'
import { studentRouter } from './student.routes.js'

export const apiRouter = Router()

apiRouter.get('/', (req, res) => {
  res.status(200).json({
    data: {
      name: 'Sunrise CyberSec Assessment API',
      version: 'v1',
      documentation: 'See server/README.md',
    },
    requestId: req.id,
  })
})

apiRouter.use('/auth', authRouter)
apiRouter.use('/admin', adminRouter)
apiRouter.use('/student', studentRouter)
apiRouter.use(healthRouter)
apiRouter.use(instituteRouter)
