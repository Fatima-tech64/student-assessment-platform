import { ApiError } from '../lib/ApiError.js'
import { env } from '../config/env.js'
import { hashPassword } from '../lib/password.js'
import { randomToken, hashToken } from '../lib/crypto.js'
import { parseCsv } from '../lib/csv.js'
import { paginationMeta } from '../lib/pagination.js'
import { Batch } from '../models/Batch.js'
import { Course } from '../models/Course.js'
import { PasswordResetToken } from '../models/PasswordResetToken.js'
import { StudentProfile } from '../models/StudentProfile.js'
import { User } from '../models/User.js'
import { revokeAllUserSessions } from './session.service.js'

const COLORS = ['#2F6FED', '#C15FA8', '#3A8F62', '#A36C2D', '#7B61C9', '#2A9D8F']

function initialsFor(name = '') {
  return name
    .split(' ')
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

function statusLabel(status) {
  if (!status) return ''
  return status.charAt(0).toUpperCase() + status.slice(1)
}

function relativeDate(value) {
  if (!value) return 'Never'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Never'
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function studentJson(profile, index = 0) {
  const user = profile.user
  const batch = profile.batch
  const course = profile.course
  return {
    id: user.studentId || user._id.toString(),
    profileId: profile._id.toString(),
    userId: user._id.toString(),
    studentId: user.studentId || '',
    name: user.name,
    initials: user.initials || initialsFor(user.name),
    email: user.email,
    mobile: profile.phone,
    batchId: batch?.code || '',
    batchName: batch?.name || '',
    course: course?.name || user.course || '',
    courseId: course?._id?.toString() || null,
    status: statusLabel(user.status),
    lastActive: relativeDate(user.lastLoginAt),
    avgScore: 0,
    attempts: 0,
    joined: profile.joinedAt ? relativeDate(profile.joinedAt) : '—',
    color: COLORS[index % COLORS.length],
    guardian: profile.guardianName,
    guardianPhone: profile.guardianPhone,
    notes: profile.notes,
  }
}

async function resolveCourseAndBatch(courseId, batchId) {
  const [course, batch] = await Promise.all([
    courseId ? Course.findOne({ _id: courseId, status: 'active' }).lean() : null,
    batchId ? Batch.findOne({ _id: batchId, status: 'active' }).lean() : null,
  ])
  if (courseId && !course) throw ApiError.notFound('Course not found.')
  if (batchId && !batch) throw ApiError.notFound('Batch not found.')
  if (batch && course && String(batch.course) !== String(course._id)) {
    throw ApiError.badRequest('The selected batch does not belong to the selected course.')
  }
  return { course, batch }
}

export async function listStudents(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1)
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20))
  const skip = (page - 1) * limit

  const userFilter = { role: 'student' }
  if (query.status && query.status !== 'all') userFilter.status = query.status
  if (query.q) {
    const term = new RegExp(String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
    userFilter.$or = [{ name: term }, { email: term }, { studentId: term }]
  }

  const matchingUsers = await User.find(userFilter).select('_id').lean()
  const profileFilter = { user: { $in: matchingUsers.map((user) => user._id) } }
  if (query.courseId) profileFilter.course = query.courseId
  if (query.batchId) profileFilter.batch = query.batchId

  const total = await StudentProfile.countDocuments(profileFilter)
  const profiles = await StudentProfile.find(profileFilter)
    .populate('user', 'name email studentId status initials lastLoginAt')
    .populate('course', 'code name')
    .populate('batch', 'code name')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean()

  return {
    students: profiles.map((profile, index) => studentJson(profile, index)),
    pagination: paginationMeta(total, page, limit),
  }
}

export async function getStudent(userId) {
  const profile = await StudentProfile.findOne({ user: userId })
    .populate('user', 'name email studentId status initials lastLoginAt')
    .populate('course', 'code name')
    .populate('batch', 'code name')
    .lean()
  if (!profile) throw ApiError.notFound('Student not found.')
  return studentJson(profile)
}

export async function createStudent(payload) {
  const { course, batch } = await resolveCourseAndBatch(payload.courseId, payload.batchId)
  const email = payload.email.toLowerCase()
  const existing = await User.findOne({ $or: [{ email }, { studentId: payload.studentId }] }).lean()
  if (existing) throw ApiError.conflict('A student with this email or student ID already exists.')

  const randomPassword = randomToken(24)
  const passwordHash = await hashPassword(randomPassword)
  let user
  try {
    user = await User.create({
      email,
      passwordHash,
      name: payload.name,
      role: 'student',
      status: payload.status || 'invited',
      studentId: payload.studentId,
      title: batch?.name || course?.name || '',
      course: course?.name || '',
      batchId: batch?.code || '',
      initials: initialsFor(payload.name),
    })
    const profile = await StudentProfile.create({
      user: user._id,
      phone: payload.phone,
      guardianName: payload.guardianName,
      guardianPhone: payload.guardianPhone,
      course: course?._id || null,
      batch: batch?._id || null,
      joinedAt: payload.joinedAt || new Date(),
      notes: payload.notes,
    })
    const populated = await StudentProfile.findById(profile._id)
      .populate('user', 'name email studentId status initials lastLoginAt')
      .populate('course', 'code name')
      .populate('batch', 'code name')
      .lean()
    return studentJson(populated)
  } catch (error) {
    if (user) {
      await StudentProfile.deleteOne({ user: user._id }).catch(() => {})
      await User.deleteOne({ _id: user._id }).catch(() => {})
    }
    throw error
  }
}

export async function updateStudent(userId, payload) {
  const user = await User.findOne({ _id: userId, role: 'student' })
  if (!user) throw ApiError.notFound('Student not found.')

  const profile = await StudentProfile.findOne({ user: userId })
  const { course, batch } = await resolveCourseAndBatch(
    payload.courseId !== undefined ? payload.courseId : profile?.course,
    payload.batchId !== undefined ? payload.batchId : profile?.batch,
  )

  const userPatch = {}
  for (const field of ['name', 'email', 'studentId', 'status']) {
    if (payload[field] !== undefined) userPatch[field] = payload[field]
  }
  if (payload.name !== undefined) userPatch.initials = initialsFor(payload.name)
  if (payload.courseId !== undefined || payload.batchId !== undefined) {
    userPatch.course = course?.name || ''
    userPatch.batchId = batch?.code || ''
    userPatch.title = batch?.name || course?.name || ''
  }
  if (userPatch.email) userPatch.email = userPatch.email.toLowerCase()

  const statusChangedToInactive =
    payload.status && ['inactive', 'suspended'].includes(payload.status) && user.status !== payload.status

  if (Object.keys(userPatch).length) {
    Object.assign(user, userPatch)
    await user.save()
  }

  if (profile) {
    const profilePatch = {}
    for (const field of ['phone', 'guardianName', 'guardianPhone', 'notes']) {
      if (payload[field] !== undefined) profilePatch[field] = payload[field]
    }
    if (payload.courseId !== undefined) profilePatch.course = course?._id || null
    if (payload.batchId !== undefined) profilePatch.batch = batch?._id || null
    if (Object.keys(profilePatch).length) {
      await StudentProfile.updateOne({ _id: profile._id }, { $set: profilePatch }, { runValidators: true })
    }
  }

  if (statusChangedToInactive) {
    await revokeAllUserSessions(user._id, `Account ${payload.status}`)
  }

  return getStudent(userId)
}

export async function setStudentStatus(userId, status) {
  if (!['active', 'inactive', 'suspended', 'invited'].includes(status)) {
    throw ApiError.badRequest('Invalid account status.')
  }
  return updateStudent(userId, { status })
}

export async function revokeStudentSessions(userId) {
  const user = await User.findOne({ _id: userId, role: 'student' }).lean()
  if (!user) throw ApiError.notFound('Student not found.')
  await revokeAllUserSessions(user._id, 'Revoked by administrator')
  return { revoked: true }
}

export async function createStudentReset(userId, req) {
  const user = await User.findOne({ _id: userId, role: 'student' })
  if (!user) throw ApiError.notFound('Student not found.')
  if (user.status === 'inactive') throw ApiError.badRequest('Reactivate the account before resetting the password.')

  const token = randomToken(32)
  await PasswordResetToken.deleteMany({ user: user._id, usedAt: null })
  await PasswordResetToken.create({
    tokenHash: hashToken(token),
    user: user._id,
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    requestedIp: req.ip || '',
  })
  return {
    message: 'A single-use reset link has been generated.',
    ...(env.isProduction
      ? {}
      : {
          devResetToken: token,
          devResetUrl: `${env.clientOrigins[0] || 'http://127.0.0.1:5173'}/#/login?resetToken=${token}`,
        }),
  }
}

export async function importStudents(text, req) {
  const rows = parseCsv(text)
  const result = { created: 0, skipped: 0, errors: [] }

  for (const [index, row] of rows.entries()) {
    const line = index + 2
    try {
      const [course, batch] = await Promise.all([
        row.courseCode ? Course.findOne({ code: String(row.courseCode).toUpperCase(), status: 'active' }).lean() : null,
        row.batchCode ? Batch.findOne({ code: String(row.batchCode).toUpperCase(), status: 'active' }).lean() : null,
      ])
      if (row.courseCode && !course) throw new Error(`Unknown course code "${row.courseCode}".`)
      if (row.batchCode && !batch) throw new Error(`Unknown batch code "${row.batchCode}".`)
      if (course && batch && String(batch.course) !== String(course._id)) {
        throw new Error('Batch does not belong to the selected course.')
      }
      if (!row.name || !row.email || !row.studentId) {
        throw new Error('Name, email and studentId are required.')
      }
      await createStudent({
        name: row.name,
        email: row.email,
        studentId: row.studentId,
        phone: row.phone,
        guardianName: row.guardianName,
        guardianPhone: row.guardianPhone,
        courseId: course?._id,
        batchId: batch?._id,
        status: 'invited',
      })
      result.created += 1
    } catch (error) {
      result.skipped += 1
      result.errors.push({ line, message: error.message })
    }
  }

  return result
}

export async function listAllStudentsForExport() {
  return (await listStudents({ limit: 100 })).students
}
