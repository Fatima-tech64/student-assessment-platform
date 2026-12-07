import { ApiError } from '../lib/ApiError.js'
import { paginationMeta } from '../lib/pagination.js'
import { Assignment } from '../models/Assignment.js'
import { Batch } from '../models/Batch.js'
import { Notification } from '../models/Notification.js'
import { StudentProfile } from '../models/StudentProfile.js'
import { Test } from '../models/Test.js'
import { TestVersion } from '../models/TestVersion.js'
import { User } from '../models/User.js'
import { getInstituteId } from './academic.service.js'
import { recordAudit } from './audit.service.js'
import { assertStudentCanAccessTest, resolveAuthorizedLevel } from './levelProgression.service.js'

const refJson = (doc) =>
  doc && (doc.code || doc.name)
    ? { id: doc._id?.toString() || String(doc), code: doc.code || '', name: doc.name || '' }
    : null

function parseDate(value, field) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) throw ApiError.badRequest(`${field} is not a valid date.`)
  return date
}

function phaseOf(assignment, now = new Date()) {
  if (assignment.cancelledAt) return 'cancelled'
  if (now < new Date(assignment.startsAt)) return 'upcoming'
  if (now > new Date(assignment.endsAt)) return 'closed'
  return 'open'
}

function statusOf(assignment, now = new Date()) {
  if (assignment.cancelledAt) return 'Cancelled'
  if (assignment.inProgressAttempt) return 'In Progress'
  if (assignment.lastResultStatus === 'evaluated' || assignment.lastResultStatus === 'released') {
    return 'Evaluated'
  }
  if ((assignment.attemptsUsed || 0) > 0) {
    if (assignment.lastAttemptStatus === 'auto_submitted') return 'Auto-Submitted'
    if (assignment.lastAttemptStatus === 'submitted') return 'Submitted'
  }
  if (now < new Date(assignment.startsAt)) return 'Not Started'
  if (now > new Date(assignment.endsAt)) return 'Expired'
  return 'Not Started'
}

export function assignmentJson(assignment, { now = new Date(), studentView = false } = {}) {
  const phase = phaseOf(assignment, now)
  const attemptsUsed = assignment.attemptsUsed || 0
  const effectiveAttemptsAllowed = (assignment.attemptsAllowed || 1) + (assignment.extraAttempts || 0)
  const canStart =
    phase === 'open' && !assignment.cancelledAt && (Boolean(assignment.inProgressAttempt) || attemptsUsed < effectiveAttemptsAllowed)
  const extensions = (assignment.adjustments || [])
    .filter((adjustment) => adjustment.type === 'extension')
    .map((adjustment) => ({
      minutes: adjustment.minutes,
      reason: adjustment.reason,
      createdAt: adjustment.createdAt,
    }))
  const test = assignment.test
  return {
    id: assignment._id.toString(),
    test: test?._id
      ? {
          id: test._id.toString(),
          title: test.title,
          status: test.status,
          course: refJson(test.course),
          level: refJson(test.level),
        }
      : { id: test?.toString?.() || null },
    testVersion: assignment.testVersion?._id?.toString?.() || assignment.testVersion?.toString?.() || null,
    student: assignment.student?._id
      ? {
          id: assignment.student._id.toString(),
          name: assignment.student.name,
          email: assignment.student.email,
          studentId: assignment.student.studentId || '',
          initials: assignment.student.initials || '',
          status: assignment.student.status,
        }
      : { id: assignment.student?.toString?.() || null },
    batch: refJson(assignment.batch),
    startsAt: assignment.startsAt,
    endsAt: assignment.endsAt,
    dueAt: assignment.dueAt,
    attemptsAllowed: assignment.attemptsAllowed,
    extraAttempts: assignment.extraAttempts || 0,
    attemptsUsed,
    effectiveAttemptsAllowed,
    status: statusOf(assignment, now),
    phase,
    canStart,
    inProgressAttempt: assignment.inProgressAttempt?._id?.toString?.() || assignment.inProgressAttempt?.toString?.() || null,
    ...(studentView
      ? {}
      : {
          resultId: assignment.lastResult?._id?.toString?.() || assignment.lastResult?.toString?.() || null,
          resultStatus: assignment.lastResultStatus || null,
        }),
    durationMinutes: assignment.policy?.durationMinutes || 0,
    releaseResults: assignment.policy?.releaseResults || 'manual',
    latePolicy: assignment.policy?.latePolicy || 'not_allowed',
    penaltyPercent: assignment.policy?.penaltyPercent || 0,
    extensions,
    remindersSent: (assignment.reminders || []).length,
    lastReminderAt: assignment.reminders?.length
      ? assignment.reminders[assignment.reminders.length - 1].sentAt
      : null,
    cancelledAt: assignment.cancelledAt,
    cancelReason: assignment.cancelReason,
    ...(studentView
      ? {}
      : {
          adjustments: (assignment.adjustments || []).map((adjustment) => ({
            type: adjustment.type,
            attempts: adjustment.attempts,
            minutes: adjustment.minutes,
            previousEndsAt: adjustment.previousEndsAt,
            newEndsAt: adjustment.newEndsAt,
            reason: adjustment.reason,
            actor: adjustment.actor?.toString?.() || null,
            createdAt: adjustment.createdAt,
          })),
        }),
    createdAt: assignment.createdAt,
    updatedAt: assignment.updatedAt,
  }
}

function sanitisePolicy(policy = {}) {
  return {
    durationMinutes: policy.durationMinutes,
    passPercent: policy.passPercent,
    negativeMarking: policy.negativeMarking,
    shuffleQuestions: policy.shuffleQuestions,
    shuffleOptions: policy.shuffleOptions,
    navigation: policy.navigation,
    attemptsAllowed: policy.attemptsAllowed,
    releaseResults: policy.releaseResults,
    showLeaderboard: policy.showLeaderboard,
    leaderboardRelease: policy.leaderboardRelease,
    fullscreenLimit: policy.fullscreenLimit,
    tabLimit: policy.tabLimit,
    integrityAction: policy.integrityAction,
    latePolicy: policy.latePolicy,
    penaltyPercent: policy.penaltyPercent,
  }
}

async function loadAssignment(id) {
  const institute = await getInstituteId()
  const assignment = await Assignment.findOne({ _id: id, institute })
    .populate({
      path: 'test',
      select: 'title status course level',
      populate: [
        { path: 'course', select: 'code name' },
        { path: 'level', select: 'code name progressionOrder' },
      ],
    })
    .populate('student', 'name email studentId initials status')
    .populate('batch', 'code name')
  if (!assignment) throw ApiError.notFound('Assignment not found.')
  return assignment
}

async function resolveTargets({ studentId, studentIds, batchId }) {
  const targetCount = [studentId, studentIds?.length ? studentIds : null, batchId].filter(Boolean).length
  if (targetCount !== 1) {
    throw ApiError.badRequest('Choose exactly one target: a student, selected students or a batch.')
  }

  let users = []
  let batch = null
  if (batchId) {
    const institute = await getInstituteId()
    batch = await Batch.findOne({ _id: batchId, institute, status: 'active' }).lean()
    if (!batch) throw ApiError.notFound('Batch not found.')
    const profiles = await StudentProfile.find({ batch: batch._id })
      .populate('user', 'name email studentId initials status')
      .lean()
    users = profiles.map((profile) => profile.user).filter((user) => user && user.status === 'active')
    if (!users.length) throw ApiError.badRequest('This batch has no active students to assign.')
  } else {
    const ids = studentId ? [studentId] : [...new Set(studentIds.map(String))]
    users = await User.find({ _id: { $in: ids }, role: 'student', status: 'active' }).lean()
    if (users.length !== ids.length) {
      throw ApiError.badRequest('Some selected students are missing or not active.')
    }
  }

  const profileDocs = await StudentProfile.find({ user: { $in: users.map((user) => user._id) } })
    .select('user batch')
    .lean()
  const batchByStudent = new Map(profileDocs.map((profile) => [profile.user.toString(), profile.batch]))
  return { users, batch, batchByStudent }
}

export async function createAssignments(payload, adminId, requestId = '') {
  const institute = await getInstituteId()
  const test = await Test.findOne({ _id: payload.testId, institute })
  if (!test) throw ApiError.notFound('Test not found.')
  if (test.status !== 'published' || !test.publishedVersion) {
    throw ApiError.conflict('Publish the test before assigning it.')
  }
  const testVersion = await TestVersion.findById(test.publishedVersion).lean()
  if (!testVersion) throw ApiError.conflict('The published test snapshot is missing.')

  const { users, batch, batchByStudent } = await resolveTargets(payload)
  const startsAt = parseDate(payload.startsAt, 'startsAt')
  const endsAt = parseDate(payload.endsAt, 'endsAt')
  if (startsAt >= endsAt) throw ApiError.badRequest('The assignment window must end after it starts.')
  const dueAt = payload.dueAt ? parseDate(payload.dueAt, 'dueAt') : endsAt
  if (dueAt < startsAt || dueAt > endsAt) {
    throw ApiError.badRequest('The due date must fall inside the assignment window.')
  }

  const policy = {
    ...testVersion.snapshot.rules,
    ...(payload.latePolicy ? { latePolicy: payload.latePolicy } : {}),
    ...(payload.penaltyPercent !== undefined ? { penaltyPercent: payload.penaltyPercent } : {}),
    ...(payload.releaseResults ? { releaseResults: payload.releaseResults } : {}),
  }
  const attemptsAllowed = payload.attemptsAllowed || policy.attemptsAllowed || 1
  const existing = await Assignment.find({ test: test._id, student: { $in: users.map((user) => user._id) } }).lean()
  const existingByStudent = new Map(existing.map((assignment) => [assignment.student.toString(), assignment]))

  const createdIds = []
  const reopenedIds = []
  let skipped = 0

  for (const user of users) {
    const previous = existingByStudent.get(user._id.toString())
    if (previous && !previous.cancelledAt) {
      skipped += 1
      continue
    }
    if (previous && previous.cancelledAt) {
      await Assignment.updateOne(
        { _id: previous._id },
        {
          $set: {
            testVersion: testVersion._id,
            startsAt,
            endsAt,
            dueAt,
            policy,
            attemptsAllowed,
            extraAttempts: 0,
            attemptsUsed: 0,
            inProgressAttempt: null,
            lastAttemptStatus: null,
            lastResult: null,
            lastResultStatus: null,
            adjustments: [],
            cancelledAt: null,
            cancelReason: '',
          },
        },
      )
      reopenedIds.push(previous._id)
      continue
    }
    const created = await Assignment.create({
      institute,
      test: test._id,
      testVersion: testVersion._id,
      student: user._id,
      batch: batch?._id || batchByStudent.get(user._id.toString()) || null,
      assignedBy: adminId,
      startsAt,
      endsAt,
      dueAt,
      policy,
      attemptsAllowed,
    })
    createdIds.push(created._id)
  }

  await recordAudit({
    institute,
    actor: adminId,
    action: 'assignment.created',
    entityType: 'Test',
    entityId: test._id,
    metadata: {
      created: createdIds.length,
      reopened: reopenedIds.length,
      skipped,
      batchId: batch?._id?.toString() || null,
      startsAt,
      endsAt,
      dueAt,
    },
    requestId,
  })

  const ids = [...createdIds, ...reopenedIds]
  const docs = ids.length
    ? await Assignment.find({ _id: { $in: ids } })
        .populate({
          path: 'test',
          select: 'title status course level',
          populate: [
            { path: 'course', select: 'code name' },
            { path: 'level', select: 'code name progressionOrder' },
          ],
        })
        .populate('student', 'name email studentId initials status')
        .populate('batch', 'code name')
    : []
  return {
    created: createdIds.length,
    reopened: reopenedIds.length,
    skipped,
    assignments: docs.map((doc) => assignmentJson(doc)),
  }
}

export async function listAssignments(query = {}) {
  const institute = await getInstituteId()
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1)
  const limit = Math.min(200, Math.max(1, Number.parseInt(query.limit, 10) || 50))
  const filter = { institute }
  if (query.testId) filter.test = query.testId
  if (query.studentId) filter.student = query.studentId
  if (query.batchId) filter.batch = query.batchId
  if (query.from || query.to) {
    filter.startsAt = {}
    filter.endsAt = {}
    if (query.to) filter.startsAt.$lte = parseDate(query.to, 'to')
    if (query.from) filter.endsAt.$gte = parseDate(query.from, 'from')
  }
  if (query.q) {
    const regex = new RegExp(String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
    const [testIds, userIds] = await Promise.all([
      Test.find({ institute, title: regex }).distinct('_id'),
      User.find({ role: 'student', $or: [{ name: regex }, { email: regex }, { studentId: regex }] }).distinct('_id'),
    ])
    filter.$or = [{ test: { $in: testIds } }, { student: { $in: userIds } }]
  }

  const docs = await Assignment.find(filter)
    .populate({
      path: 'test',
      select: 'title status course level',
      populate: [
        { path: 'course', select: 'code name' },
        { path: 'level', select: 'code name progressionOrder' },
      ],
    })
    .populate('student', 'name email studentId initials status')
    .populate('batch', 'code name')
    .sort({ startsAt: -1 })
    .limit(1000)

  const now = new Date()
  let mapped = docs.map((doc) => assignmentJson(doc, { now }))
  if (query.phase && query.phase !== 'all') mapped = mapped.filter((item) => item.phase === query.phase)
  if (query.status && query.status !== 'all') mapped = mapped.filter((item) => item.status === query.status)
  const total = mapped.length
  return {
    assignments: mapped.slice((page - 1) * limit, page * limit),
    pagination: paginationMeta(total, page, limit),
  }
}

export async function getAssignment(id) {
  return assignmentJson(await loadAssignment(id))
}

export async function studentAssignments(userId, query = {}) {
  const now = new Date()
  const filter = { student: userId, cancelledAt: null }
  const scope = query.scope || 'all'
  if (scope === 'open') {
    filter.startsAt = { $lte: now }
    filter.endsAt = { $gte: now }
  } else if (scope === 'upcoming') {
    filter.startsAt = { $gt: now }
  } else if (scope === 'past') {
    filter.endsAt = { $lt: now }
  }

  const docs = await Assignment.find(filter)
    .populate({
      path: 'test',
      select: 'title status course level',
      populate: [
        { path: 'course', select: 'code name' },
        { path: 'level', select: 'code name progressionOrder' },
      ],
    })
    .populate('batch', 'code name')
    .sort({ startsAt: 1 })
    .limit(200)

  // Students see only assessments for their current authorised level. Future
  // levels are not returned at all, so their titles and question counts never
  // reach the student API. Legacy assessments without a progression level keep
  // working as before.
  const institute = await getInstituteId()
  const authorized = await resolveAuthorizedLevel(userId, institute)
  const authorizedOrder = Number(authorized?.progressionOrder || 0)
  const visible = docs.filter((doc) => {
    if (!doc.test || doc.test.status === 'archived') return false
    const order = doc.test.level?.progressionOrder
    return order === null || order === undefined || Number(order) === authorizedOrder
  })

  return visible.map((doc) => {
    const json = assignmentJson(doc, { now, studentView: true })
    return {
      ...json,
      levelLocked: false,
      canStart: json.canStart,
      lockReason: '',
    }
  })
}

export async function studentAssignmentDetail(userId, id) {
  const assignment = await Assignment.findOne({ _id: id, student: userId, cancelledAt: null })
    .populate({
      path: 'test',
      select: 'title description status course level',
      populate: [
        { path: 'course', select: 'code name' },
        { path: 'level', select: 'code name progressionOrder' },
      ],
    })
    .populate('batch', 'code name')
  if (!assignment) throw ApiError.notFound('Assignment not found.')
  await assertStudentCanAccessTest(userId, assignment.test?.level, assignment.institute)
  const version = await TestVersion.findById(assignment.testVersion).lean()
  if (!version) throw ApiError.notFound('Assignment snapshot not found.')
  return {
    ...assignmentJson(assignment, { studentView: true }),
    instructions: version.snapshot.instructions,
    description: version.snapshot.description,
    policy: sanitisePolicy(version.snapshot.rules),
    questionCount: version.snapshot.totalQuestions,
    totalMarks: version.snapshot.totalMarks,
    passMarks: version.snapshot.passMarks,
  }
}

export async function addExtraAttempt(id, payload, adminId) {
  const assignment = await loadAssignment(id)
  if (assignment.cancelledAt) throw ApiError.badRequest('Cancelled assignments cannot be changed.')
  const attempts = Number(payload.attempts) || 1
  assignment.extraAttempts = (assignment.extraAttempts || 0) + attempts
  assignment.adjustments.push({
    type: 'extra_attempt',
    attempts,
    reason: payload.reason,
    actor: adminId,
  })
  await assignment.save()
  await recordAudit({
    institute: assignment.institute,
    actor: adminId,
    action: 'assignment.extra_attempt',
    entityType: 'Assignment',
    entityId: assignment._id,
    reason: payload.reason,
    metadata: { attempts, extraAttempts: assignment.extraAttempts, testId: assignment.test?._id?.toString?.() },
  })
  return getAssignment(id)
}

export async function extendAssignment(id, payload, adminId) {
  const assignment = await loadAssignment(id)
  if (assignment.cancelledAt) throw ApiError.badRequest('Cancelled assignments cannot be changed.')
  const minutes = Number(payload.minutes)
  const previousEndsAt = new Date(assignment.endsAt)
  const newEndsAt = new Date(previousEndsAt.getTime() + minutes * 60 * 1000)
  assignment.endsAt = newEndsAt
  assignment.dueAt = newEndsAt
  assignment.adjustments.push({
    type: 'extension',
    minutes,
    previousEndsAt,
    newEndsAt,
    reason: payload.reason,
    actor: adminId,
  })
  await assignment.save()
  await recordAudit({
    institute: assignment.institute,
    actor: adminId,
    action: 'assignment.extension',
    entityType: 'Assignment',
    entityId: assignment._id,
    reason: payload.reason,
    metadata: { minutes, previousEndsAt, newEndsAt, testId: assignment.test?._id?.toString?.() },
  })
  if (payload.notify !== false) {
    await createNotification({
      institute: assignment.institute,
      userId: assignment.student?._id || assignment.student,
      type: 'reminder',
      title: 'Assessment time extended',
      body: `${assignment.test?.title || 'Your assessment'} has ${minutes} extra minutes. The new deadline is ${newEndsAt.toISOString()}.`,
      link: `/student/instructions/${assignment._id}`,
      assignmentId: assignment._id,
      dedupeKey: `extension:${assignment._id}:${Date.now()}`,
    })
  }
  return getAssignment(id)
}

export async function cancelAssignment(id, payload, adminId) {
  const assignment = await loadAssignment(id)
  if (assignment.cancelledAt) return getAssignment(id)
  assignment.cancelledAt = new Date()
  assignment.cancelReason = payload.reason
  await assignment.save()
  await recordAudit({
    institute: assignment.institute,
    actor: adminId,
    action: 'assignment.cancelled',
    entityType: 'Assignment',
    entityId: assignment._id,
    reason: payload.reason,
    metadata: { testId: assignment.test?._id?.toString?.() },
  })
  return getAssignment(id)
}

async function createNotification({ institute, userId, type, title, body, link, assignmentId, dedupeKey }) {
  if (dedupeKey) {
    const existing = await Notification.findOne({ user: userId, dedupeKey }).select('_id').lean()
    if (existing) return null
  }
  try {
    return await Notification.create({
      institute,
      user: userId,
      type,
      title,
      body,
      link,
      assignment: assignmentId,
      dedupeKey,
    })
  } catch (error) {
    if (error?.code === 11000) return null
    throw error
  }
}

export async function remindAssignment(id, payload, adminId) {
  const assignment = await loadAssignment(id)
  if (assignment.cancelledAt) throw ApiError.badRequest('Cancelled assignments cannot be reminded.')
  const dayKey = new Date().toISOString().slice(0, 10)
  const notification = await createNotification({
    institute: assignment.institute,
    userId: assignment.student?._id || assignment.student,
    type: 'reminder',
    title: `Reminder: ${assignment.test?.title || 'Assessment'}`,
    body:
      payload.message ||
      `Your assessment window closes on ${new Date(assignment.endsAt).toISOString()}. Open the instructions to prepare.`,
    link: `/student/instructions/${assignment._id}`,
    assignmentId: assignment._id,
    dedupeKey: `assignment-reminder:${assignment._id}:${dayKey}`,
  })
  if (notification) {
    assignment.reminders.push({ sentAt: new Date(), sentBy: adminId, notification: notification._id })
    await assignment.save()
    await recordAudit({
      institute: assignment.institute,
      actor: adminId,
      action: 'assignment.reminder',
      entityType: 'Assignment',
      entityId: assignment._id,
      reason: 'Student reminder sent',
      metadata: { notificationId: notification._id.toString(), testId: assignment.test?._id?.toString?.() },
    })
  }
  return {
    sent: Boolean(notification),
    alreadySent: !notification,
    assignment: assignmentJson(assignment),
  }
}

export async function listNotifications(userId, query = {}) {
  const filter = { user: userId }
  if (query.unread === 'true') filter.readAt = null
  const docs = await Notification.find(filter).sort({ createdAt: -1 }).limit(100).lean()
  return docs.map((doc) => ({
    id: doc._id.toString(),
    type: doc.type,
    title: doc.title,
    body: doc.body,
    link: doc.link,
    assignment: doc.assignment?.toString() || null,
    readAt: doc.readAt,
    createdAt: doc.createdAt,
  }))
}

export async function markNotificationRead(userId, id) {
  const notification = await Notification.findOneAndUpdate(
    { _id: id, user: userId },
    { $set: { readAt: new Date() } },
    { new: true },
  ).lean()
  if (!notification) throw ApiError.notFound('Notification not found.')
  return { id: notification._id.toString(), readAt: notification.readAt }
}

export async function markAllNotificationsRead(userId) {
  const result = await Notification.updateMany({ user: userId, readAt: null }, { $set: { readAt: new Date() } })
  return { updated: result.modifiedCount || 0 }
}

export async function assignmentCalendar(query = {}) {
  const institute = await getInstituteId()
  const from = query.from ? parseDate(query.from, 'from') : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
  const to = query.to ? parseDate(query.to, 'to') : new Date(Date.now() + 60 * 24 * 60 * 60 * 1000)
  const docs = await Assignment.find({
    institute,
    cancelledAt: null,
    startsAt: { $lte: to },
    endsAt: { $gte: from },
  })
    .populate('test', 'title status')
    .populate('student', 'name studentId')
    .populate('batch', 'code name')
    .sort({ startsAt: 1 })
    .limit(1000)
  return docs.map((doc) => ({
    assignmentId: doc._id.toString(),
    test: doc.test ? { id: doc.test._id.toString(), title: doc.test.title } : null,
    student: doc.student ? { id: doc.student._id.toString(), name: doc.student.name, studentId: doc.student.studentId } : null,
    batch: refJson(doc.batch),
    startsAt: doc.startsAt,
    endsAt: doc.endsAt,
    dueAt: doc.dueAt,
    phase: phaseOf(doc),
  }))
}
