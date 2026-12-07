import { Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { asyncHandler } from '../lib/asyncHandler.js'
import { ApiError } from '../lib/ApiError.js'
import { toCsv, sendCsv } from '../lib/csv.js'
import { createPdf } from '../lib/pdf.js'
import { validateBody } from '../lib/validate.js'
import { env } from '../config/env.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { Institute } from '../models/Institute.js'
import {
  createBatch,
  createCourse,
  createLevel,
  createSubject,
  createTopic,
  getBatchRoster,
  getInstituteId,
  listBatches,
  listCourses,
  listLevels,
  listSubjects,
  listTopics,
  updateBatch,
  updateCourse,
  updateLevel,
  updateSubject,
  updateTopic,
} from '../services/academic.service.js'
import {
  createStudent,
  createStudentReset,
  getStudent,
  importStudents,
  listAllStudentsForExport,
  listStudents,
  revokeStudentSessions,
  setStudentStatus,
  updateStudent,
} from '../services/student.service.js'
import {
  academicOptions,
  createQuestion,
  duplicateQuestion,
  getMediaPath,
  getQuestion,
  importQuestions,
  listQuestionVersions,
  listQuestions,
  questionImportTemplate,
  removeQuestionMedia,
  saveQuestionMedia,
  setQuestionStatus,
  updateQuestion,
} from '../services/question.service.js'
import {
  addExtraAttempt,
  assignmentCalendar,
  cancelAssignment,
  createAssignments,
  extendAssignment,
  getAssignment,
  listAssignments,
  remindAssignment,
} from '../services/assignment.service.js'
import { listAuditLogs } from '../services/audit.service.js'
import {
  approveLevelProgressionRequest,
  getLevelProgressionRequest,
  listLevelProgressionRequests,
  rejectLevelProgressionRequest,
} from '../services/levelProgression.service.js'
import { getLeaderboard } from '../services/leaderboard.service.js'
import {
  bulkReleaseTestResults,
  getAdminResult,
  listAdminResults,
  releaseResult,
  reviewResult,
} from '../services/result.service.js'
import {
  getAdminAttempt,
  integrityTimeline,
  listAdminAttempts,
  reviewAttempt,
  reviewQueue,
} from '../services/attempt.service.js'
import {
  archiveTest,
  createTest,
  duplicateTest,
  getTest,
  listTests,
  listTestVersions,
  previewTest,
  publishTest,
  unpublishTest,
  updateTest,
} from '../services/test.service.js'

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
})

const idSchema = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid identifier.')

const courseSchema = z.object({
  code: z.string().trim().min(2).max(24),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(300).optional(),
  status: z.enum(['active', 'archived']).optional(),
})

const subjectSchema = z.object({
  courseId: idSchema,
  code: z.string().trim().min(2).max(24),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(300).optional(),
  status: z.enum(['active', 'archived']).optional(),
})

const topicSchema = z.object({
  subjectId: idSchema,
  code: z.string().trim().min(2).max(24),
  name: z.string().trim().min(2).max(120),
  order: z.coerce.number().int().min(0).optional(),
  status: z.enum(['active', 'archived']).optional(),
})

const levelSchema = z.object({
  code: z.string().trim().min(2).max(24),
  name: z.string().trim().min(2).max(80),
  order: z.coerce.number().int().min(0).optional(),
  progressionOrder: z.coerce.number().int().min(1).optional(),
  status: z.enum(['active', 'archived']).optional(),
})

const batchSchema = z.object({
  code: z.string().trim().min(2).max(24),
  name: z.string().trim().min(2).max(120),
  courseId: idSchema,
  mentorId: idSchema.nullish(),
  academicYear: z.string().trim().max(20).optional(),
  capacity: z.coerce.number().int().min(1).max(1000).optional(),
  schedule: z.string().trim().max(120).optional(),
  status: z.enum(['active', 'archived']).optional(),
})

const studentSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  studentId: z.string().trim().min(2).max(40),
  phone: z.string().trim().max(40).optional(),
  guardianName: z.string().trim().max(120).optional(),
  guardianPhone: z.string().trim().max(40).optional(),
  courseId: idSchema.optional(),
  batchId: idSchema.optional(),
  status: z.enum(['active', 'invited', 'inactive', 'suspended']).optional(),
  notes: z.string().trim().max(500).optional(),
})

const studentUpdateSchema = studentSchema.partial()

const levelRequestRejectSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
})

const questionSchema = z.object({
  courseId: idSchema,
  subjectId: idSchema,
  topicId: idSchema,
  levelId: idSchema,
  type: z.enum(['single_choice', 'multiple_select', 'true_false', 'short_answer']),
  text: z.string().trim().min(3).max(5000),
  options: z.array(z.string()).optional(),
  correct: z.array(z.coerce.number().int()).optional(),
  answerText: z.string().max(1000).optional(),
  marks: z.coerce.number().min(0.5).max(100),
  negativeMarks: z.coerce.number().min(0).max(100).optional(),
  explanation: z.string().max(3000).optional(),
  tags: z.union([z.array(z.string()), z.string()]).optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
})

const questionUpdateSchema = questionSchema.partial()

const testRulesSchema = z.object({
  durationMinutes: z.coerce.number().int().min(1).max(300).optional(),
  passPercent: z.coerce.number().min(0).max(100).optional(),
  negativeMarking: z.boolean().optional(),
  shuffleQuestions: z.boolean().optional(),
  shuffleOptions: z.boolean().optional(),
  navigation: z.enum(['free', 'sequential']).optional(),
  attemptsAllowed: z.coerce.number().int().min(1).max(10).optional(),
  releaseResults: z.enum(['immediate', 'after_window', 'manual']).optional(),
  showLeaderboard: z.boolean().optional(),
  leaderboardRelease: z.enum(['after_window', 'after_results', 'manual']).optional(),
  fullscreenLimit: z.coerce.number().int().min(0).max(50).optional(),
  tabLimit: z.coerce.number().int().min(0).max(50).optional(),
  integrityAction: z.enum(['warn', 'auto_submit', 'auto_submit_after_exceed', 'flag']).optional(),
  latePolicy: z.enum(['not_allowed', 'allow_with_penalty']).optional(),
  penaltyPercent: z.coerce.number().min(0).max(100).optional(),
})

const randomPoolSchema = z.object({
  courseId: idSchema.optional(),
  subjectId: idSchema.optional(),
  topicId: idSchema.optional(),
  levelId: idSchema.optional(),
  type: z.enum(['single_choice', 'multiple_select', 'true_false', 'short_answer']).optional(),
  count: z.coerce.number().int().min(1).max(200),
})

const testSelectionSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('manual'),
    questionIds: z.array(idSchema).max(200).default([]),
  }),
  z.object({
    mode: z.literal('random'),
    pools: z.array(randomPoolSchema).min(1).max(10),
  }),
])

const testCreateSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(1000).optional(),
  instructions: z.string().trim().max(4000).optional(),
  courseId: idSchema,
  subjectId: idSchema.nullable().optional(),
  levelId: idSchema.nullable().optional(),
  rules: testRulesSchema.optional(),
  selection: testSelectionSchema.optional(),
})

const testUpdateSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().max(1000).optional(),
  instructions: z.string().trim().max(4000).optional(),
  courseId: idSchema.optional(),
  subjectId: idSchema.nullable().optional(),
  levelId: idSchema.nullable().optional(),
  rules: testRulesSchema.optional(),
  selection: testSelectionSchema.optional(),
})

const assignmentCreateSchema = z
  .object({
    testId: idSchema,
    studentId: idSchema.optional(),
    studentIds: z.array(idSchema).min(1).max(200).optional(),
    batchId: idSchema.optional(),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    dueAt: z.coerce.date().optional(),
    attemptsAllowed: z.coerce.number().int().min(1).max(10).optional(),
    latePolicy: z.enum(['not_allowed', 'allow_with_penalty']).optional(),
    penaltyPercent: z.coerce.number().min(0).max(100).optional(),
    releaseResults: z.enum(['immediate', 'after_window', 'manual']).optional(),
  })
  .superRefine((data, context) => {
    const targets = [data.studentId, data.studentIds?.length ? data.studentIds : null, data.batchId].filter(Boolean)
    if (targets.length !== 1) {
      context.addIssue({ code: 'custom', message: 'Choose exactly one target: a student, selected students or a batch.' })
    }
    if (data.startsAt >= data.endsAt) {
      context.addIssue({ code: 'custom', message: 'The assignment window must end after it starts.' })
    }
    if (data.dueAt && (data.dueAt < data.startsAt || data.dueAt > data.endsAt)) {
      context.addIssue({ code: 'custom', message: 'The due date must fall inside the assignment window.' })
    }
  })

const extraAttemptSchema = z.object({
  attempts: z.coerce.number().int().min(1).max(5).default(1),
  reason: z.string().trim().min(3).max(500),
})

const extensionSchema = z.object({
  minutes: z.coerce.number().int().min(1).max(1440),
  reason: z.string().trim().min(3).max(500),
  notify: z.boolean().optional(),
})

const cancelAssignmentSchema = z.object({
  reason: z.string().trim().min(3).max(500),
})

const reminderSchema = z.object({
  message: z.string().trim().max(1000).optional(),
})

const auditQuerySchema = z.object({
  entityType: z.string().trim().max(40).optional(),
  entityId: idSchema.optional(),
  action: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
})

const attemptReviewSchema = z.object({
  decision: z.enum(['cleared', 'confirmed']),
  reason: z.string().trim().min(3).max(500),
})

const resultReleaseSchema = z.object({
  reason: z.string().trim().max(500).optional(),
})

const resultReviewSchema = z.object({
  feedback: z.string().trim().max(2000).optional(),
  reviews: z
    .array(
      z.object({
        questionId: z.string().trim().min(1).max(40),
        marksAwarded: z.coerce.number().min(0).max(100),
        feedback: z.string().trim().max(1000).optional(),
      }),
    )
    .min(1)
    .max(200),
})

const instituteUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  legalName: z.string().trim().max(180).optional(),
  tagline: z.string().trim().max(180).optional(),
  email: z.string().trim().email().max(180).optional(),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(240).optional(),
  academicYear: z.string().trim().max(20).optional(),
  timezone: z.string().trim().max(60).optional(),
})

function csvText(req) {
  if (req.file?.buffer?.length) return req.file.buffer.toString('utf8')
  if (typeof req.body?.csv === 'string' && req.body.csv.trim()) return req.body.csv
  throw ApiError.badRequest('Upload a CSV file or send its content in the csv field.')
}

export const adminRouter = Router()

adminRouter.use(requireAuth, requireRole('admin'))

// --------------------------------------------------------------------------
// Institute profile
// --------------------------------------------------------------------------

adminRouter.get(
  '/institute',
  asyncHandler(async (req, res) => {
    const institute = await Institute.findOne({ status: 'active' }).lean()
    if (!institute) throw ApiError.notFound('Institute profile not configured.')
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
      },
      requestId: req.id,
    })
  }),
)

adminRouter.patch(
  '/institute',
  validateBody(instituteUpdateSchema),
  asyncHandler(async (req, res) => {
    const institute = await Institute.findOneAndUpdate(
      { status: 'active' },
      { $set: req.body },
      { new: true, runValidators: true },
    ).lean()
    if (!institute) throw ApiError.notFound('Institute profile not configured.')
    res.status(200).json({ data: { id: institute._id.toString(), ...req.body }, requestId: req.id })
  }),
)

// --------------------------------------------------------------------------
// Academic structure
// --------------------------------------------------------------------------

adminRouter.get('/academic/options', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await academicOptions(), requestId: req.id })
}))

adminRouter.get('/academic/courses', asyncHandler(async (req, res) => {
  res.status(200).json({ data: { courses: await listCourses(req.query) }, requestId: req.id })
}))

adminRouter.post('/academic/courses', validateBody(courseSchema), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await createCourse(req.body), requestId: req.id })
}))

adminRouter.patch('/academic/courses/:id', validateBody(courseSchema.partial()), asyncHandler(async (req, res) => {
  res.status(200).json({ data: await updateCourse(req.params.id, req.body), requestId: req.id })
}))

adminRouter.get('/academic/subjects', asyncHandler(async (req, res) => {
  res.status(200).json({ data: { subjects: await listSubjects(req.query) }, requestId: req.id })
}))

adminRouter.post('/academic/subjects', validateBody(subjectSchema), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await createSubject(req.body), requestId: req.id })
}))

adminRouter.patch('/academic/subjects/:id', validateBody(subjectSchema.partial()), asyncHandler(async (req, res) => {
  res.status(200).json({ data: await updateSubject(req.params.id, req.body), requestId: req.id })
}))

adminRouter.get('/academic/topics', asyncHandler(async (req, res) => {
  res.status(200).json({ data: { topics: await listTopics(req.query) }, requestId: req.id })
}))

adminRouter.post('/academic/topics', validateBody(topicSchema), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await createTopic(req.body), requestId: req.id })
}))

adminRouter.patch('/academic/topics/:id', validateBody(topicSchema.partial()), asyncHandler(async (req, res) => {
  res.status(200).json({ data: await updateTopic(req.params.id, req.body), requestId: req.id })
}))

adminRouter.get('/academic/levels', asyncHandler(async (req, res) => {
  res.status(200).json({ data: { levels: await listLevels(req.query) }, requestId: req.id })
}))

adminRouter.post('/academic/levels', validateBody(levelSchema), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await createLevel(req.body), requestId: req.id })
}))

adminRouter.patch('/academic/levels/:id', validateBody(levelSchema.partial()), asyncHandler(async (req, res) => {
  res.status(200).json({ data: await updateLevel(req.params.id, req.body), requestId: req.id })
}))

adminRouter.get('/academic/batches', asyncHandler(async (req, res) => {
  res.status(200).json({ data: { batches: await listBatches(req.query) }, requestId: req.id })
}))

adminRouter.post('/academic/batches', validateBody(batchSchema), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await createBatch(req.body), requestId: req.id })
}))

adminRouter.patch('/academic/batches/:id', validateBody(batchSchema.partial()), asyncHandler(async (req, res) => {
  res.status(200).json({ data: await updateBatch(req.params.id, req.body), requestId: req.id })
}))

adminRouter.get('/academic/batches/:id/roster', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await getBatchRoster(req.params.id), requestId: req.id })
}))

// --------------------------------------------------------------------------
// Students
// --------------------------------------------------------------------------

adminRouter.get('/students/import/template', (req, res) => {
  const csv = [
    'name,email,studentId,phone,courseCode,batchCode,guardianName,guardianPhone',
    'Aarav Mehta,aarav.mehta@student.sunrisecybersec.in,STU-2026-041,+91 98450 21148,CEH,CEH-04,Rakesh Mehta,+91 98450 00000',
  ].join('\r\n')
  sendCsv(res, 'student-import-template.csv', csv)
})

adminRouter.get(
  '/students/export',
  asyncHandler(async (req, res) => {
    const students = await listAllStudentsForExport()
    const csv = toCsv(
      ['Student ID', 'Name', 'Email', 'Mobile', 'Course', 'Batch', 'Status', 'Joined', 'Guardian'],
      students.map((student) => [
        student.studentId,
        student.name,
        student.email,
        student.mobile,
        student.course,
        student.batchId,
        student.status,
        student.joined,
        student.guardian,
      ]),
    )
    sendCsv(res, 'students.csv', csv)
  }),
)

adminRouter.get('/students', asyncHandler(async (req, res) => {
  const data = await listStudents(req.query)
  res.status(200).json({ data, requestId: req.id })
}))

adminRouter.post('/students', validateBody(studentSchema), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await createStudent(req.body), requestId: req.id })
}))

adminRouter.get('/students/:id', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await getStudent(req.params.id), requestId: req.id })
}))

adminRouter.patch('/students/:id', validateBody(studentUpdateSchema), asyncHandler(async (req, res) => {
  res.status(200).json({ data: await updateStudent(req.params.id, req.body), requestId: req.id })
}))

adminRouter.post('/students/:id/deactivate', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await setStudentStatus(req.params.id, 'inactive'), requestId: req.id })
}))

adminRouter.post('/students/:id/reactivate', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await setStudentStatus(req.params.id, 'active'), requestId: req.id })
}))

adminRouter.post('/students/:id/revoke-sessions', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await revokeStudentSessions(req.params.id), requestId: req.id })
}))

adminRouter.post('/students/:id/reset-password', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await createStudentReset(req.params.id, req), requestId: req.id })
}))

adminRouter.post(
  '/students/import',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const result = await importStudents(csvText(req), req)
    res.status(200).json({ data: result, requestId: req.id })
  }),
)

// --------------------------------------------------------------------------
// Questions
// --------------------------------------------------------------------------

// --------------------------------------------------------------------------
// Level progression requests
// --------------------------------------------------------------------------

adminRouter.get('/level-requests', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await listLevelProgressionRequests(req.query), requestId: req.id })
}))

adminRouter.get('/level-requests/:id', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await getLevelProgressionRequest(req.params.id), requestId: req.id })
}))

adminRouter.post('/level-requests/:id/approve', asyncHandler(async (req, res) => {
  res.status(200).json({
    data: await approveLevelProgressionRequest(req.params.id, req.user._id, { requestId: req.id }),
    requestId: req.id,
  })
}))

adminRouter.post('/level-requests/:id/reject', validateBody(levelRequestRejectSchema), asyncHandler(async (req, res) => {
  res.status(200).json({
    data: await rejectLevelProgressionRequest(req.params.id, req.body, req.user._id, { requestId: req.id }),
    requestId: req.id,
  })
}))

adminRouter.get('/questions/import/template', (req, res) => {
  sendCsv(res, 'question-import-template.csv', questionImportTemplate())
})

adminRouter.get('/questions', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await listQuestions(req.query), requestId: req.id })
}))

adminRouter.post('/questions', validateBody(questionSchema), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await createQuestion(req.body, req.user._id), requestId: req.id })
}))

adminRouter.post(
  '/questions/import',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const result = await importQuestions(csvText(req), req.user._id)
    res.status(200).json({ data: result, requestId: req.id })
  }),
)

adminRouter.get('/questions/:id', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await getQuestion(req.params.id), requestId: req.id })
}))

adminRouter.patch('/questions/:id', validateBody(questionUpdateSchema), asyncHandler(async (req, res) => {
  res.status(200).json({
    data: await updateQuestion(req.params.id, req.body, req.user._id),
    requestId: req.id,
  })
}))

adminRouter.post('/questions/:id/duplicate', asyncHandler(async (req, res) => {
  res.status(201).json({ data: await duplicateQuestion(req.params.id, req.user._id), requestId: req.id })
}))

adminRouter.patch(
  '/questions/:id/status',
  validateBody(z.object({ status: z.enum(['draft', 'published', 'archived']) })),
  asyncHandler(async (req, res) => {
    res.status(200).json({
      data: await setQuestionStatus(req.params.id, req.body.status, req.user._id),
      requestId: req.id,
    })
  }),
)

adminRouter.get('/questions/:id/versions', asyncHandler(async (req, res) => {
  res.status(200).json({ data: { versions: await listQuestionVersions(req.params.id) }, requestId: req.id })
}))

adminRouter.post(
  '/questions/:id/media',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    res.status(201).json({
      data: await saveQuestionMedia(req.params.id, req.file, req.user._id),
      requestId: req.id,
    })
  }),
)

adminRouter.get(
  '/questions/:id/media/:mediaId',
  asyncHandler(async (req, res) => {
    const { asset, absolute } = await getMediaPath(req.params.id, req.params.mediaId)
    res.type(asset.mime)
    res.setHeader('Content-Disposition', 'inline')
    res.sendFile(absolute)
  }),
)

adminRouter.delete('/questions/:id/media/:mediaId', asyncHandler(async (req, res) => {
  res.status(200).json({
    data: await removeQuestionMedia(req.params.id, req.params.mediaId),
    requestId: req.id,
  })
}))

// --------------------------------------------------------------------------
// Tests and snapshots
// --------------------------------------------------------------------------

adminRouter.get('/tests', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await listTests(req.query), requestId: req.id })
}))

adminRouter.post('/tests', validateBody(testCreateSchema), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await createTest(req.body, req.user._id), requestId: req.id })
}))

adminRouter.get('/tests/:id/versions', asyncHandler(async (req, res) => {
  res.status(200).json({ data: { versions: await listTestVersions(req.params.id) }, requestId: req.id })
}))

adminRouter.get('/tests/:id/preview', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await previewTest(req.params.id), requestId: req.id })
}))

adminRouter.get('/tests/:id', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await getTest(req.params.id), requestId: req.id })
}))

adminRouter.patch('/tests/:id', validateBody(testUpdateSchema), asyncHandler(async (req, res) => {
  res.status(200).json({ data: await updateTest(req.params.id, req.body, req.user._id), requestId: req.id })
}))

adminRouter.post('/tests/:id/publish', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await publishTest(req.params.id, req.user._id, req.id), requestId: req.id })
}))

adminRouter.post('/tests/:id/unpublish', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await unpublishTest(req.params.id, req.user._id), requestId: req.id })
}))

adminRouter.post('/tests/:id/duplicate', asyncHandler(async (req, res) => {
  res.status(201).json({ data: await duplicateTest(req.params.id, req.user._id), requestId: req.id })
}))

adminRouter.post('/tests/:id/archive', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await archiveTest(req.params.id, req.user._id), requestId: req.id })
}))

// --------------------------------------------------------------------------
// Assignments and scheduling
// --------------------------------------------------------------------------

adminRouter.get('/assignments', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await listAssignments(req.query), requestId: req.id })
}))

adminRouter.get('/assignments/calendar', asyncHandler(async (req, res) => {
  res.status(200).json({ data: { events: await assignmentCalendar(req.query) }, requestId: req.id })
}))

adminRouter.post('/assignments', validateBody(assignmentCreateSchema), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await createAssignments(req.body, req.user._id, req.id), requestId: req.id })
}))

adminRouter.get('/assignments/:id', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await getAssignment(req.params.id), requestId: req.id })
}))

adminRouter.post('/assignments/:id/extra-attempt', validateBody(extraAttemptSchema), asyncHandler(async (req, res) => {
  res.status(200).json({ data: await addExtraAttempt(req.params.id, req.body, req.user._id), requestId: req.id })
}))

adminRouter.post('/assignments/:id/extend', validateBody(extensionSchema), asyncHandler(async (req, res) => {
  res.status(200).json({ data: await extendAssignment(req.params.id, req.body, req.user._id), requestId: req.id })
}))

adminRouter.post('/assignments/:id/cancel', validateBody(cancelAssignmentSchema), asyncHandler(async (req, res) => {
  res.status(200).json({ data: await cancelAssignment(req.params.id, req.body, req.user._id), requestId: req.id })
}))

adminRouter.post('/assignments/:id/remind', validateBody(reminderSchema), asyncHandler(async (req, res) => {
  res.status(200).json({ data: await remindAssignment(req.params.id, req.body, req.user._id), requestId: req.id })
}))

// --------------------------------------------------------------------------
// Results, reports and leaderboard
adminRouter.get('/results', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await listAdminResults(req.query), requestId: req.id })
}))

adminRouter.get('/results/:id', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await getAdminResult(req.params.id), requestId: req.id })
}))

adminRouter.post('/results/:id/release', validateBody(resultReleaseSchema), asyncHandler(async (req, res) => {
  res.status(200).json({ data: await releaseResult(req.params.id, req.body, req.user._id, req.id), requestId: req.id })
}))

adminRouter.post('/results/:id/review', validateBody(resultReviewSchema), asyncHandler(async (req, res) => {
  res.status(200).json({ data: await reviewResult(req.params.id, req.body, req.user._id, req.id), requestId: req.id })
}))

adminRouter.post('/tests/:id/release-results', validateBody(resultReleaseSchema), asyncHandler(async (req, res) => {
  res.status(200).json({
    data: await bulkReleaseTestResults(req.params.id, req.body, req.user._id, req.id),
    requestId: req.id,
  })
}))

adminRouter.get('/leaderboard', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await getLeaderboard(req.query), requestId: req.id })
}))

adminRouter.get('/reports/export', asyncHandler(async (req, res) => {
  const data = await listAdminResults({ ...req.query, limit: 100 })
  const format = req.query.format === 'pdf' ? 'pdf' : 'csv'
  const testTitle = data.results[0]?.test?.title || 'All tests'
  if (format === 'csv') {
    const csv = toCsv(
      ['Attempt', 'Student', 'Student ID', 'Test', 'Batch', 'Score', 'Total', 'Percent', 'Status', 'Submitted', 'Submission type', 'Tab changes', 'Fullscreen exits'],
      data.results.map((result) => [
        result.id,
        result.student?.name || '',
        result.student?.studentId || '',
        result.test?.title || '',
        result.batch?.name || '',
        result.marks,
        result.totalMarks,
        result.percentage,
        result.status,
        result.submittedAt,
        result.attemptNumber,
        result.integrity?.counts?.tab || 0,
        result.integrity?.counts?.fullscreen || 0,
      ]),
    )
    return sendCsv(res, 'sunrise-results.csv', csv)
  }
  const generatedAt = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date())
  const reference = `SUNRISE-RPT-${new Date().toISOString().slice(0, 10)}-${String(Date.now()).slice(-4)}`
  const pdf = createPdf({
    title: 'Assessment performance report',
    subtitle: `Scope: ${testTitle}`,
    meta: [
      `Generated: ${generatedAt}`,
      `Reference: ${reference}`,
      `Attempts included: ${data.results.length}`,
    ],
    sections: [
      {
        heading: 'Result summary',
        lines: data.results.slice(0, 80).map(
          (result) => `${result.student?.name || 'Student'} | ${result.test?.title || 'Test'} | ${result.percentage}% | ${result.status}`,
        ),
      },
      {
        heading: 'Integrity and release notes',
        lines: [
          'Scores are generated from server-authoritative results.',
          'Integrity events are policy signals and require authorised human review.',
          'Answer keys are only disclosed according to the configured release policy.',
        ],
      },
    ],
    reference,
    generatedAt,
  })
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="sunrise-assessment-report.pdf"`)
  res.status(200).send(pdf)
}))

// Attempts and integrity review
// --------------------------------------------------------------------------

adminRouter.get('/attempts', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await listAdminAttempts(req.query), requestId: req.id })
}))

adminRouter.get('/integrity/review', asyncHandler(async (req, res) => {
  res.status(200).json({ data: { attempts: await reviewQueue(req.query) }, requestId: req.id })
}))

adminRouter.get('/attempts/:id/integrity', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await integrityTimeline(req.params.id), requestId: req.id })
}))

adminRouter.get('/attempts/:id', asyncHandler(async (req, res) => {
  res.status(200).json({ data: await getAdminAttempt(req.params.id), requestId: req.id })
}))

adminRouter.patch('/attempts/:id/review', validateBody(attemptReviewSchema), asyncHandler(async (req, res) => {
  res.status(200).json({
    data: await reviewAttempt(req.params.id, req.body, req.user._id, req.id),
    requestId: req.id,
  })
}))

// --------------------------------------------------------------------------
// Audit log
// --------------------------------------------------------------------------

adminRouter.get('/audit', asyncHandler(async (req, res) => {
  const parsed = auditQuerySchema.safeParse(req.query)
  if (!parsed.success) throw ApiError.badRequest('Check the audit filters and try again.')
  const institute = await getInstituteId()
  res.status(200).json({
    data: {
      logs: await listAuditLogs({
        institute,
        entityType: parsed.data.entityType,
        entityId: parsed.data.entityId,
        action: parsed.data.action,
        limit: parsed.data.limit || 50,
      }),
    },
    requestId: req.id,
  })
}))
