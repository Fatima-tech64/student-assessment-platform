import { ApiError } from '../lib/ApiError.js'
import { paginationMeta } from '../lib/pagination.js'
import { Level } from '../models/Level.js'
import { LevelProgressionRequest } from '../models/LevelProgressionRequest.js'
import { Result } from '../models/Result.js'
import { StudentProfile } from '../models/StudentProfile.js'
import { Test } from '../models/Test.js'
import { User } from '../models/User.js'
import { getInstituteId } from './academic.service.js'
import { recordAudit } from './audit.service.js'
import {
  notificationJson,
  sendLevelApprovalStudentNotification,
  sendLevelCompletionAdminNotification,
  sendLevelRejectionStudentNotification,
} from './email.service.js'
import { logger } from '../lib/logger.js'

const STATUS_MAP = {
  all: null,
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
}

const idString = (value) => value?._id?.toString?.() || value?.toString?.() || null

function studentSnapshot(request) {
  const student = request.student?._id ? request.student : null
  return {
    id: student ? student._id.toString() : idString(request.student),
    name: student?.name || request.studentName || '',
    studentId: student?.studentId || request.studentId || '',
    email: student?.email || request.studentEmail || '',
    status: student?.status || '',
    initials: student?.initials || '',
  }
}

export function levelRequestJson(request) {
  const student = studentSnapshot(request)
  return {
    id: request._id.toString(),
    student,
    studentName: request.studentName || student.name,
    studentId: request.studentId || student.studentId,
    studentEmail: request.studentEmail || student.email,
    completedLevel: {
      id: idString(request.completedLevel),
      name: request.completedLevelName || '',
      order: request.completedLevelOrder,
    },
    requestedLevel: {
      id: idString(request.requestedLevel),
      name: request.requestedLevelName || '',
      order: request.requestedLevelOrder,
    },
    assessment: {
      id: idString(request.assessment),
      name: request.assessmentName || '',
    },
    attemptId: idString(request.attempt),
    assignmentId: idString(request.assignment),
    resultId: idString(request.result),
    score: request.score,
    totalMarks: request.totalMarks,
    percentage: request.percentage,
    completionStatus: request.completionStatus,
    completionDate: request.completionDate,
    status: request.status,
    rejectionReason: request.rejectionReason || '',
    reviewedBy: request.reviewedBy?._id
      ? {
          id: request.reviewedBy._id.toString(),
          name: request.reviewedBy.name || '',
          email: request.reviewedBy.email || '',
        }
      : idString(request.reviewedBy)
        ? { id: idString(request.reviewedBy), name: '', email: '' }
        : null,
    reviewedAt: request.reviewedAt,
    notifications: {
      admin: notificationJson(request.adminNotification),
      student: notificationJson(request.studentNotification),
    },
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
  }
}

async function activeProgressionLevels(institute) {
  return Level.find({ institute, status: 'active', progressionOrder: { $ne: null } })
    .sort({ progressionOrder: 1 })
    .lean()
}

// Student-facing serializer deliberately omits marks, percentages and result
// references. Results remain available to administrators only.
function studentLevelRequestJson(request) {
  const json = levelRequestJson(request)
  return {
    id: json.id,
    completedLevel: json.completedLevel,
    requestedLevel: json.requestedLevel,
    assessment: json.assessment,
    completionStatus: json.completionStatus,
    completionDate: json.completionDate,
    status: json.status,
    rejectionReason: json.rejectionReason,
    reviewedAt: json.reviewedAt,
    createdAt: json.createdAt,
    updatedAt: json.updatedAt,
  }
}

export async function resolveAuthorizedLevel(studentId, institute) {
  const profile = await StudentProfile.findOne({ user: studentId })
    .select('authorizedLevel completedLevels')
    .lean()
  if (profile?.authorizedLevel) {
    const authorized = await Level.findOne({
      _id: profile.authorizedLevel,
      institute,
      status: 'active',
    }).lean()
    if (authorized) return authorized
  }
  return Level.findOne({ institute, status: 'active', progressionOrder: { $ne: null } })
    .sort({ progressionOrder: 1 })
    .lean()
}

export async function assertStudentCanAccessTest(studentId, levelId, institute) {
  if (!levelId) return
  const level = await Level.findOne({ _id: levelId, institute }).select('name progressionOrder status').lean()
  if (!level || level.progressionOrder === null || level.progressionOrder === undefined) return
  if (level.status !== 'active') {
    throw ApiError.forbidden('This assessment level is not currently available.')
  }
  const authorized = await resolveAuthorizedLevel(studentId, institute)
  const currentOrder = Number(authorized?.progressionOrder || 0)
  const targetOrder = Number(level.progressionOrder)
  if (!authorized || targetOrder !== currentOrder) {
    throw ApiError.forbidden(
      targetOrder > currentOrder
        ? `${level.name || 'This level'} is locked. Complete your current level and wait for administrator approval.`
        : `This assessment belongs to an earlier level. Your current access is ${authorized?.name || 'a different level'}.`,
    )
  }
}

export async function levelLockedForStudent(studentId, level, institute) {
  if (!level || level.progressionOrder === null || level.progressionOrder === undefined) return false
  const authorized = await resolveAuthorizedLevel(studentId, institute)
  return !authorized || Number(level.progressionOrder) !== Number(authorized.progressionOrder)
}

async function recordCompletedLevel(profileId, result, level, completionDate) {
  await StudentProfile.updateOne(
    { _id: profileId, 'completedLevels.level': { $ne: level._id } },
    {
      $push: {
        completedLevels: {
          level: level._id,
          assessment: result.test,
          result: result._id,
          score: Number(result.marks) || 0,
          totalMarks: Number(result.totalMarks) || 0,
          completedAt: completionDate,
        },
      },
      $set: { progressionUpdatedAt: new Date() },
    },
  )
}

async function attachAdminEmailStatus(request, requestId) {
  let notification
  try {
    notification = await sendLevelCompletionAdminNotification(request.toObject ? request.toObject() : request, {
      requestId,
    })
  } catch (error) {
    logger.error({ err: error?.message, requestId }, 'Level completion email could not be sent')
    notification = {
      status: 'failed',
      attemptedAt: new Date(),
      sentAt: null,
      error: String(error?.message || error).slice(0, 1000),
      messageId: '',
    }
  }
  await LevelProgressionRequest.updateOne(
    { _id: request._id },
    { $set: { adminNotification: notification } },
  )
  return notification
}

/**
 * Called only after the backend has created and scored a submitted attempt.
 * A failed notification never changes the saved assessment or progression record.
 */
export async function maybeCreateProgressionRequestForResult(resultOrId, { requestId = '' } = {}) {
  try {
    const resultId = resultOrId?._id || resultOrId
    const result = await Result.findById(resultId).lean()
    if (!result) return null
    if (result.manualReviewPending > 0) return null
    if (!['evaluated', 'released'].includes(result.status)) return null
    if (!result.passed) return null

    const institute = result.institute
    const level = await Level.findOne({ _id: result.level, institute }).lean()
    if (!level || level.progressionOrder === null || level.progressionOrder === undefined) return null

    const [user, profile] = await Promise.all([
      User.findOne({ _id: result.student, role: 'student' }).select('name email studentId status').lean(),
      StudentProfile.findOne({ user: result.student }),
    ])
    if (!user || !profile || user.status !== 'active') return null

    const completedOrder = Number(level.progressionOrder)
    const authorized = await resolveAuthorizedLevel(result.student, institute)
    const authorizedOrder = Number(authorized?.progressionOrder || 0)
    const completionDate = result.submittedAt || result.evaluatedAt || new Date()

    // A level only becomes a progression request when it is the student's
    // current authorised level. A higher-level attempt completed out of
    // sequence cannot unlock or request anything.
    if (!authorized || completedOrder !== authorizedOrder) {
      if (authorized && completedOrder <= authorizedOrder) {
        await recordCompletedLevel(profile._id, result, level, completionDate)
      }
      return null
    }

    const nextLevel = await Level.findOne({
      institute,
      status: 'active',
      progressionOrder: { $gt: completedOrder },
    })
      .sort({ progressionOrder: 1 })
      .lean()
    if (!nextLevel) return null

    // One request per student per completed level. This is also enforced by a
    // unique index so concurrent submission callbacks remain safe.
    const existing = await LevelProgressionRequest.findOne({
      student: user._id,
      completedLevel: level._id,
      institute,
    })
    if (existing) {
      await recordCompletedLevel(profile._id, result, level, completionDate)
      return existing
    }

    const assessment = await Test.findById(result.test).select('title').lean()
    let request
    try {
      request = await LevelProgressionRequest.create({
        institute,
        student: user._id,
        studentProfile: profile._id,
        studentId: user.studentId || '',
        studentName: user.name,
        studentEmail: user.email,
        completedLevel: level._id,
        completedLevelName: level.name,
        completedLevelOrder: completedOrder,
        requestedLevel: nextLevel._id,
        requestedLevelName: nextLevel.name,
        requestedLevelOrder: Number(nextLevel.progressionOrder),
        assessment: result.test,
        assessmentName: assessment?.title || 'Assessment',
        assignment: result.assignment,
        attempt: result.attempt,
        result: result._id,
        score: Number(result.marks) || 0,
        totalMarks: Number(result.totalMarks) || 0,
        percentage: Number(result.percentage) || 0,
        completionStatus: 'Completed',
        completionDate,
        status: 'Pending',
        dedupeKey: `${user._id.toString()}:${level._id.toString()}`,
        adminNotification: { status: 'pending' },
        studentNotification: { status: 'pending' },
      })
    } catch (error) {
      if (error?.code === 11000) {
        return LevelProgressionRequest.findOne({ student: user._id, completedLevel: level._id, institute })
      }
      throw error
    }

    await recordCompletedLevel(profile._id, result, level, completionDate)
    await recordAudit({
      institute,
      actor: user._id,
      action: 'level_progression.requested',
      entityType: 'LevelProgressionRequest',
      entityId: request._id,
      reason: `${level.name} completed; ${nextLevel.name} approval requested`,
      metadata: {
        resultId: result._id.toString(),
        assessmentId: result.test.toString(),
        score: result.marks,
        totalMarks: result.totalMarks,
        percentage: result.percentage,
      },
      requestId,
    })

    await attachAdminEmailStatus(request, requestId)
    return request
  } catch (error) {
    // Progression/email infrastructure must never roll back a scored result.
    logger.error(
      { err: error?.message || String(error), requestId },
      'Level progression request could not be created',
    )
    return null
  }
}

export async function listLevelProgressionRequests(query = {}) {
  const institute = await getInstituteId()
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1)
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20))
  const filter = { institute }
  const status = STATUS_MAP[String(query.status || 'all').toLowerCase()] ?? null
  if (status) filter.status = status
  if (query.q) {
    const term = new RegExp(String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
    filter.$or = [
      { studentName: term },
      { studentId: term },
      { studentEmail: term },
      { assessmentName: term },
      { completedLevelName: term },
      { requestedLevelName: term },
    ]
  }

  const [docs, total, countsRows] = await Promise.all([
    LevelProgressionRequest.find(filter)
      .populate('student', 'name email studentId status initials')
      .populate('reviewedBy', 'name email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    LevelProgressionRequest.countDocuments(filter),
    LevelProgressionRequest.aggregate([
      { $match: { institute } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ])

  const counts = { all: 0, pending: 0, approved: 0, rejected: 0 }
  for (const row of countsRows) {
    counts.all += row.count
    const key = String(row._id || '').toLowerCase()
    if (key in counts) counts[key] = row.count
  }

  return {
    requests: docs.map(levelRequestJson),
    counts,
    pagination: paginationMeta(total, page, limit),
  }
}

export async function getLevelProgressionRequest(id) {
  const institute = await getInstituteId()
  const request = await LevelProgressionRequest.findOne({ _id: id, institute })
    .populate('student', 'name email studentId status initials course batchId')
    .populate('reviewedBy', 'name email')
    .populate({
      path: 'studentProfile',
      populate: [
        { path: 'course', select: 'code name' },
        { path: 'batch', select: 'code name' },
      ],
    })
    .lean()
  if (!request) throw ApiError.notFound('Level progression request not found.')

  const [result, assessment, profile] = await Promise.all([
    Result.findById(request.result).lean(),
    Test.findById(request.assessment).select('title totalMarks passMarks rules status').lean(),
    request.studentProfile,
  ])

  return {
    ...levelRequestJson(request),
    studentProfile: profile
      ? {
          phone: profile.phone || '',
          guardianName: profile.guardianName || '',
          guardianPhone: profile.guardianPhone || '',
          course: profile.course?.name || '',
          batch: profile.batch?.name || '',
          joinedAt: profile.joinedAt || null,
          authorizedLevel: idString(profile.authorizedLevel),
        }
      : null,
    assessmentDetail: assessment
      ? {
          id: assessment._id.toString(),
          title: assessment.title,
          totalMarks: assessment.totalMarks,
          passMarks: assessment.passMarks,
          status: assessment.status,
        }
      : null,
    result: result
      ? {
          id: result._id.toString(),
          marks: result.marks,
          totalMarks: result.totalMarks,
          percentage: result.percentage,
          passMarks: result.passMarks,
          passed: result.passed,
          status: result.status,
          correctCount: result.correctCount,
          wrongCount: result.wrongCount,
          unansweredCount: result.unansweredCount,
          totalQuestions: result.totalQuestions,
          submittedAt: result.submittedAt,
          breakdown: (result.breakdown || []).map((item) => ({
            questionId: item.questionId,
            text: item.text,
            type: item.type,
            marks: item.marks,
            marksAwarded: item.marksAwarded,
            answered: item.answered,
            correctAnswer: item.correctAnswer,
          })),
        }
      : null,
  }
}

export async function approveLevelProgressionRequest(id, adminId, { requestId = '' } = {}) {
  const institute = await getInstituteId()
  const request = await LevelProgressionRequest.findOne({ _id: id, institute })
  if (!request) throw ApiError.notFound('Level progression request not found.')
  if (request.status !== 'Pending') {
    throw ApiError.conflict('This request has already been reviewed.')
  }

  const [completedLevel, requestedLevel, nextLevel, result, profile] = await Promise.all([
    Level.findOne({ _id: request.completedLevel, institute }).lean(),
    Level.findOne({ _id: request.requestedLevel, institute, status: 'active' }).lean(),
    Level.findOne({
      institute,
      status: 'active',
      progressionOrder: { $gt: request.completedLevelOrder },
    })
      .sort({ progressionOrder: 1 })
      .lean(),
    Result.findOne({ _id: request.result, student: request.student }).lean(),
    StudentProfile.findOne({ user: request.student }),
  ])

  if (!completedLevel || !requestedLevel) throw ApiError.conflict('The configured level pair is no longer valid.')
  if (!nextLevel || String(nextLevel._id) !== String(requestedLevel._id)) {
    throw ApiError.conflict('The requested level is not the next configured level.')
  }
  if (!result || !result.passed || result.manualReviewPending > 0) {
    throw ApiError.conflict('Server-side completion could not be verified for this request.')
  }
  if (!profile) throw ApiError.conflict('The student profile no longer exists.')

  const authorized = await resolveAuthorizedLevel(request.student, institute)
  if (!authorized) throw ApiError.conflict('No current authorised level is configured.')
  if (Number(authorized.progressionOrder) >= Number(requestedLevel.progressionOrder)) {
    throw ApiError.conflict('The student already has access to this level or higher.')
  }
  if (Number(authorized.progressionOrder) !== Number(completedLevel.progressionOrder)) {
    throw ApiError.conflict('The student’s current level no longer matches this request.')
  }

  const reviewedAt = new Date()
  const updated = await LevelProgressionRequest.findOneAndUpdate(
    { _id: request._id, institute, status: 'Pending' },
    {
      $set: {
        status: 'Approved',
        reviewedBy: adminId,
        reviewedAt,
        rejectionReason: '',
      },
    },
    { new: true },
  )
  if (!updated) throw ApiError.conflict('This request has already been reviewed.')

  try {
    const profileUpdate = await StudentProfile.updateOne(
      {
        _id: profile._id,
        $or: [
          { authorizedLevel: null },
          { authorizedLevel: completedLevel._id },
        ],
      },
      {
        $set: {
          authorizedLevel: requestedLevel._id,
          progressionUpdatedAt: reviewedAt,
        },
      },
    )
    if (!profileUpdate.matchedCount) {
      throw ApiError.conflict('The student’s authorised level changed while this request was being reviewed.')
    }
    await recordCompletedLevel(profile._id, result, completedLevel, result.submittedAt || reviewedAt)
  } catch (error) {
    await LevelProgressionRequest.updateOne(
      { _id: request._id, status: 'Approved' },
      { $set: { status: 'Pending', reviewedBy: null, reviewedAt: null } },
    ).catch(() => {})
    throw error
  }

  await recordAudit({
    institute,
    actor: adminId,
    action: 'level_progression.approved',
    entityType: 'LevelProgressionRequest',
    entityId: request._id,
    reason: `${completedLevel.name} approved; ${requestedLevel.name} granted`,
    metadata: {
      studentId: request.studentId,
      completedLevel: completedLevel._id.toString(),
      requestedLevel: requestedLevel._id.toString(),
      previousAuthorizedLevel: authorized._id.toString(),
    },
    requestId,
  })

  try {
    const notification = await sendLevelApprovalStudentNotification(updated, { requestId })
    await LevelProgressionRequest.updateOne(
      { _id: request._id },
      { $set: { studentNotification: notification } },
    )
  } catch (error) {
    logger.error({ err: error?.message, requestId }, 'Level approval email could not be sent')
  }

  return getLevelProgressionRequest(request._id)
}

export async function rejectLevelProgressionRequest(id, payload, adminId, { requestId = '' } = {}) {
  const institute = await getInstituteId()
  const reason = String(payload.reason || '').trim()
  if (reason.length < 3) throw ApiError.badRequest('Provide a rejection reason of at least 3 characters.')

  const updated = await LevelProgressionRequest.findOneAndUpdate(
    { _id: id, institute, status: 'Pending' },
    {
      $set: {
        status: 'Rejected',
        rejectionReason: reason,
        reviewedBy: adminId,
        reviewedAt: new Date(),
      },
    },
    { new: true },
  )
  if (!updated) {
    const existing = await LevelProgressionRequest.findOne({ _id: id, institute }).select('status').lean()
    if (!existing) throw ApiError.notFound('Level progression request not found.')
    throw ApiError.conflict('This request has already been reviewed.')
  }

  await recordAudit({
    institute,
    actor: adminId,
    action: 'level_progression.rejected',
    entityType: 'LevelProgressionRequest',
    entityId: id,
    reason,
    metadata: {
      studentId: updated.studentId,
      completedLevel: idString(updated.completedLevel),
      requestedLevel: idString(updated.requestedLevel),
    },
    requestId,
  })

  try {
    const notification = await sendLevelRejectionStudentNotification(updated, { requestId })
    await LevelProgressionRequest.updateOne(
      { _id: updated._id },
      { $set: { studentNotification: notification } },
    )
  } catch (error) {
    logger.error({ err: error?.message, requestId }, 'Level rejection email could not be sent')
  }

  return getLevelProgressionRequest(id)
}

export async function getStudentProgression(studentId) {
  const [user, institute, profile] = await Promise.all([
    User.findOne({ _id: studentId, role: 'student' }).select('name email studentId status initials').lean(),
    getInstituteId(),
    StudentProfile.findOne({ user: studentId }).lean(),
  ])
  if (!user) throw ApiError.notFound('Student not found.')

  const levels = await activeProgressionLevels(institute)
  const requests = await LevelProgressionRequest.find({ student: studentId, institute })
    .sort({ createdAt: -1 })
    .lean()
  const authorized = await resolveAuthorizedLevel(studentId, institute)
  const authorizedOrder = Number(authorized?.progressionOrder || 0)
  const completedByLevel = new Map(
    (profile?.completedLevels || []).map((entry) => [String(entry.level), entry]),
  )
  const pendingByRequested = new Map()
  const rejectedByRequested = new Map()
  for (const request of requests) {
    if (request.status === 'Pending') pendingByRequested.set(String(request.requestedLevel), request)
    if (request.status === 'Rejected') rejectedByRequested.set(String(request.requestedLevel), request)
  }

  const items = levels.map((level) => {
    const completed = completedByLevel.get(String(level._id))
    const pending = pendingByRequested.get(String(level._id))
    const rejected = rejectedByRequested.get(String(level._id))
    let status = 'Locked'
    if (completed) status = 'Completed'
    else if (Number(level.progressionOrder) <= authorizedOrder) status = 'Unlocked'
    else if (pending) status = 'Awaiting Approval'
    else if (rejected) status = 'Rejected'

    return {
      id: level._id.toString(),
      code: level.code,
      name: level.name,
      order: level.progressionOrder,
      status,
      completedAt: completed?.completedAt || null,
      request: pending
        ? studentLevelRequestJson(pending)
        : rejected
          ? studentLevelRequestJson(rejected)
          : null,
      rejectionReason: rejected?.rejectionReason || '',
    }
  })

  return {
    currentLevel: authorized
      ? {
          id: authorized._id.toString(),
          code: authorized.code,
          name: authorized.name,
          order: authorized.progressionOrder,
        }
      : null,
    levels: items,
    requests: requests.map(studentLevelRequestJson),
    completedLevels: (profile?.completedLevels || []).map((entry) => ({
      levelId: idString(entry.level),
      assessmentId: idString(entry.assessment),
      completedAt: entry.completedAt,
    })),
  }
}
