import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../lib/asyncHandler.js'
import { validateBody } from '../lib/validate.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { getStudent } from '../services/student.service.js'
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  studentAssignmentDetail,
  studentAssignments,
} from '../services/assignment.service.js'
import {
  getStudentAttempt,
  listStudentAttempts,
  recordIntegrityEvent,
  saveAnswers,
  startAttempt,
  submitAttempt,
} from '../services/attempt.service.js'
import { getStudentProgression } from '../services/levelProgression.service.js'

const answerSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().trim().min(1).max(40),
        selected: z.array(z.coerce.number().int().min(0)).max(10).optional(),
        text: z.string().max(5000).optional(),
        timeSpentSeconds: z.coerce.number().min(0).max(86400).optional(),
        firstInteractionAt: z.coerce.date().optional(),
        lastInteractionAt: z.coerce.date().optional(),
        answerChanges: z.coerce.number().int().min(0).max(10000).optional(),
        views: z.coerce.number().int().min(0).max(10000).optional(),
      }),
    )
    .max(200),
  flagged: z.array(z.string().trim().min(1).max(40)).max(200).optional(),
  idempotencyKey: z.string().trim().max(120).optional(),
  analytics: z
    .object({
      keyboardCount: z.coerce.number().int().min(0).max(1000000).optional(),
      navigationSequence: z.array(z.object({ questionId: z.string().max(40), at: z.coerce.date() })).max(2000).optional(),
      questionStats: z.record(z.any()).optional(),
    })
    .optional(),
})

const submitSchema = z.object({
  idempotencyKey: z.string().trim().max(120).optional(),
})

const integritySchema = z.object({
  type: z.enum([
    'fullscreen_exit',
    'visibility_change',
    'focus_loss',
    'copy',
    'paste',
    'cut',
    'context_menu',
    'keyboard_shortcut',
    'other',
  ]),
  occurredAt: z.coerce.date().optional(),
  metadata: z.record(z.any()).optional(),
})

export const studentRouter = Router()

studentRouter.use(requireAuth, requireRole('student'))

studentRouter.get(
  '/profile',
  asyncHandler(async (req, res) => {
    res.status(200).json({
      data: {
        user: req.user.toSafeJSON(),
        profile: await getStudent(req.user._id),
      },
      requestId: req.id,
    })
  }),
)

studentRouter.get(
  '/progression',
  asyncHandler(async (req, res) => {
    res.status(200).json({ data: await getStudentProgression(req.user._id), requestId: req.id })
  }),
)

studentRouter.get(
  '/assignments',
  asyncHandler(async (req, res) => {
    res.status(200).json({
      data: { assignments: await studentAssignments(req.user._id, req.query) },
      requestId: req.id,
    })
  }),
)

studentRouter.get(
  '/assignments/:id',
  asyncHandler(async (req, res) => {
    res.status(200).json({
      data: await studentAssignmentDetail(req.user._id, req.params.id),
      requestId: req.id,
    })
  }),
)

studentRouter.post(
  '/assignments/:id/start',
  asyncHandler(async (req, res) => {
    const result = await startAttempt(req.user._id, req.params.id, req.id)
    res.status(result.resumed ? 200 : 201).json({ data: result, requestId: req.id })
  }),
)

studentRouter.get(
  '/attempts',
  asyncHandler(async (req, res) => {
    res.status(200).json({ data: await listStudentAttempts(req.user._id, req.query), requestId: req.id })
  }),
)

studentRouter.get(
  '/attempts/:id',
  asyncHandler(async (req, res) => {
    res.status(200).json({
      data: { attempt: await getStudentAttempt(req.user._id, req.params.id, req.id) },
      requestId: req.id,
    })
  }),
)

studentRouter.patch(
  '/attempts/:id/answers',
  validateBody(answerSchema),
  asyncHandler(async (req, res) => {
    res.status(200).json({
      data: { attempt: await saveAnswers(req.user._id, req.params.id, req.body, req.id) },
      requestId: req.id,
    })
  }),
)

studentRouter.post(
  '/attempts/:id/submit',
  validateBody(submitSchema),
  asyncHandler(async (req, res) => {
    res.status(200).json({
      data: { attempt: await submitAttempt(req.user._id, req.params.id, req.id) },
      requestId: req.id,
    })
  }),
)

studentRouter.post(
  '/attempts/:id/integrity',
  validateBody(integritySchema),
  asyncHandler(async (req, res) => {
    res.status(201).json({
      data: await recordIntegrityEvent(req.user._id, req.params.id, req.body, req),
      requestId: req.id,
    })
  }),
)

studentRouter.get(
  '/notifications',
  asyncHandler(async (req, res) => {
    res.status(200).json({
      data: { notifications: await listNotifications(req.user._id, req.query) },
      requestId: req.id,
    })
  }),
)

studentRouter.patch(
  '/notifications/read-all',
  asyncHandler(async (req, res) => {
    res.status(200).json({ data: await markAllNotificationsRead(req.user._id), requestId: req.id })
  }),
)

studentRouter.patch(
  '/notifications/:id/read',
  asyncHandler(async (req, res) => {
    res.status(200).json({ data: await markNotificationRead(req.user._id, req.params.id), requestId: req.id })
  }),
)
