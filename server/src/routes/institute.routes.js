import { Router } from 'express'
import { asyncHandler } from '../lib/asyncHandler.js'
import { ApiError } from '../lib/ApiError.js'
import { Institute } from '../models/Institute.js'

export const instituteRouter = Router()

instituteRouter.get(
  '/institute',
  asyncHandler(async (req, res) => {
    const institute = await Institute.findOne({ status: 'active' }).sort({ createdAt: 1 }).lean()

    if (!institute) {
      throw ApiError.notFound('Institute profile has not been configured yet. Run the seed script.')
    }

    res.status(200).json({
      data: {
        id: institute._id.toString(),
        code: institute.code,
        name: institute.name,
        legalName: institute.legalName,
        tagline: institute.tagline,
        email: institute.email,
        phone: institute.phone,
        address: institute.address,
        academicYear: institute.academicYear,
        timezone: institute.timezone,
        createdAt: institute.createdAt,
        updatedAt: institute.updatedAt,
      },
      requestId: req.id,
    })
  }),
)
