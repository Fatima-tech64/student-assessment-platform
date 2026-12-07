import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileTypeFromBuffer } from 'file-type'
import { env } from '../config/env.js'
import { ApiError } from '../lib/ApiError.js'
import { parseCsv } from '../lib/csv.js'
import { paginationMeta } from '../lib/pagination.js'
import { Batch } from '../models/Batch.js'
import { Course } from '../models/Course.js'
import { Level } from '../models/Level.js'
import { MediaAsset } from '../models/MediaAsset.js'
import { Question } from '../models/Question.js'
import { QuestionVersion } from '../models/QuestionVersion.js'
import { Subject } from '../models/Subject.js'
import { Topic } from '../models/Topic.js'
import { getInstituteId } from './academic.service.js'

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp'])
const TYPE_ALIASES = {
  single: 'single_choice',
  single_choice: 'single_choice',
  'single choice': 'single_choice',
  multiple: 'multiple_select',
  multiple_select: 'multiple_select',
  'multiple select': 'multiple_select',
  true_false: 'true_false',
  'true/false': 'true_false',
  'true / false': 'true_false',
  short: 'short_answer',
  short_answer: 'short_answer',
  'short answer': 'short_answer',
}

const refJson = (doc) =>
  doc ? { id: doc._id?.toString() || doc.id, code: doc.code, name: doc.name } : null

export function questionAdminJson(doc) {
  return {
    id: doc._id.toString(),
    course: refJson(doc.course),
    subject: refJson(doc.subject),
    topic: refJson(doc.topic),
    level: refJson(doc.level),
    type: doc.type,
    text: doc.text,
    options: doc.options,
    correct: doc.correct,
    answerText: doc.answerText,
    marks: doc.marks,
    negativeMarks: doc.negativeMarks,
    explanation: doc.explanation,
    tags: doc.tags,
    status: doc.status,
    version: doc.version,
    usageCount: doc.usageCount,
    archivedAt: doc.archivedAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

function normaliseType(value) {
  const key = String(value || '').trim().toLowerCase()
  return TYPE_ALIASES[key] || null
}

function validateContent(payload) {
  const type = normaliseType(payload.type)
  if (!type) throw ApiError.badRequest('Unsupported question type.')
  const options = Array.isArray(payload.options)
    ? payload.options.map((option) => String(option).trim()).filter(Boolean)
    : []
  let correct = Array.isArray(payload.correct) ? [...new Set(payload.correct.map(Number))] : []

  if (type === 'true_false') {
    if (options.length === 0) options.push('True', 'False')
    if (options.length !== 2) throw ApiError.badRequest('True/false questions must have two options.')
    if (correct.length !== 1 || ![0, 1].includes(correct[0])) {
      throw ApiError.badRequest('Choose True or False as the correct answer.')
    }
  }

  if (type === 'single_choice') {
    if (options.length < 2) throw ApiError.badRequest('Single-choice questions need at least two options.')
    if (correct.length !== 1 || correct[0] < 0 || correct[0] >= options.length) {
      throw ApiError.badRequest('Choose exactly one correct option.')
    }
  }

  if (type === 'multiple_select') {
    if (options.length < 2) throw ApiError.badRequest('Multiple-select questions need at least two options.')
    if (!correct.length || correct.some((index) => index < 0 || index >= options.length)) {
      throw ApiError.badRequest('Choose at least one correct option.')
    }
  }

  if (type === 'short_answer') {
    correct = []
  }

  if (!payload.text || String(payload.text).trim().length < 3) {
    throw ApiError.badRequest('Question text is required.')
  }
  if (!Number.isFinite(Number(payload.marks)) || Number(payload.marks) <= 0) {
    throw ApiError.badRequest('Marks must be greater than zero.')
  }

  return {
    type,
    text: String(payload.text).trim(),
    options: type === 'short_answer' ? [] : options,
    correct,
    answerText: type === 'short_answer' ? String(payload.answerText || '').trim() : '',
    marks: Number(payload.marks),
    negativeMarks: Math.max(0, Number(payload.negativeMarks) || 0),
    explanation: String(payload.explanation || '').trim(),
    tags: Array.isArray(payload.tags)
      ? [...new Set(payload.tags.map((tag) => String(tag).trim()).filter(Boolean))]
      : String(payload.tags || '')
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
  }
}

async function resolveTaxonomy(payload) {
  const institute = await getInstituteId()
  const course = await Course.findOne({ _id: payload.courseId, status: 'active' }).lean()
  if (!course) throw ApiError.notFound('Course not found.')
  const subject = await Subject.findOne({ _id: payload.subjectId, course: course._id, status: 'active' }).lean()
  if (!subject) throw ApiError.notFound('Subject not found for this course.')
  const topic = await Topic.findOne({ _id: payload.topicId, subject: subject._id, status: 'active' }).lean()
  if (!topic) throw ApiError.notFound('Topic not found for this subject.')
  const level = await Level.findOne({ _id: payload.levelId, institute, status: 'active' }).lean()
  if (!level) throw ApiError.notFound('Level not found.')
  return { course, subject, topic, level }
}

function snapshotOf(question) {
  return {
    course: question.course,
    subject: question.subject,
    topic: question.topic,
    level: question.level,
    type: question.type,
    text: question.text,
    options: question.options,
    correct: question.correct,
    answerText: question.answerText,
    marks: question.marks,
    negativeMarks: question.negativeMarks,
    explanation: question.explanation,
    tags: question.tags,
  }
}

async function createVersion(question, adminId, reason = 'Question created') {
  await QuestionVersion.create({
    question: question._id,
    version: question.version,
    snapshot: snapshotOf(question),
    reason,
    createdBy: adminId,
  })
}

export async function listQuestions(query = {}) {
  const institute = await getInstituteId()
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1)
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20))
  const filter = { institute }
  if (query.status && query.status !== 'all') filter.status = query.status
  if (query.courseId) filter.course = query.courseId
  if (query.subjectId) filter.subject = query.subjectId
  if (query.topicId) filter.topic = query.topicId
  if (query.levelId) filter.level = query.levelId
  if (query.type) filter.type = normaliseType(query.type) || query.type
  if (query.q) {
    const term = new RegExp(String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
    filter.$or = [{ text: term }, { tags: term }]
  }

  const total = await Question.countDocuments(filter)
  const docs = await Question.find(filter)
    .populate('course', 'code name')
    .populate('subject', 'code name')
    .populate('topic', 'code name')
    .populate('level', 'code name')
    .sort({ updatedAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean()

  return {
    questions: docs.map(questionAdminJson),
    pagination: paginationMeta(total, page, limit),
  }
}

export async function getQuestion(id) {
  const question = await Question.findById(id)
    .populate('course', 'code name')
    .populate('subject', 'code name')
    .populate('topic', 'code name')
    .populate('level', 'code name')
    .lean()
  if (!question) throw ApiError.notFound('Question not found.')
  const media = await MediaAsset.find({ question: id }).sort({ createdAt: 1 }).lean()
  return {
    ...questionAdminJson(question),
    media: media.map((asset) => ({
      id: asset._id.toString(),
      originalName: asset.originalName,
      mime: asset.mime,
      size: asset.size,
      createdAt: asset.createdAt,
    })),
  }
}

export async function createQuestion(payload, adminId) {
  const taxonomy = await resolveTaxonomy(payload)
  const content = validateContent(payload)
  const institute = await getInstituteId()
  const question = await Question.create({
    institute,
    course: taxonomy.course._id,
    subject: taxonomy.subject._id,
    topic: taxonomy.topic._id,
    level: taxonomy.level._id,
    ...content,
    status: payload.status || 'draft',
    version: 1,
    createdBy: adminId,
    updatedBy: adminId,
  })
  try {
    await createVersion(question, adminId)
  } catch (error) {
    await Question.deleteOne({ _id: question._id })
    throw error
  }
  return getQuestion(question._id)
}

export async function updateQuestion(id, payload, adminId, reason = 'Question updated') {
  const existing = await Question.findById(id).lean()
  if (!existing) throw ApiError.notFound('Question not found.')

  const taxonomy = await resolveTaxonomy({
    courseId: payload.courseId || existing.course,
    subjectId: payload.subjectId || existing.subject,
    topicId: payload.topicId || existing.topic,
    levelId: payload.levelId || existing.level,
  })
  const merged = {
    ...existing,
    ...payload,
    courseId: taxonomy.course._id,
    subjectId: taxonomy.subject._id,
    topicId: taxonomy.topic._id,
    levelId: taxonomy.level._id,
  }
  const content = validateContent(merged)
  const nextVersion = existing.version + 1

  const question = await Question.findByIdAndUpdate(
    id,
    {
      $set: {
        course: taxonomy.course._id,
        subject: taxonomy.subject._id,
        topic: taxonomy.topic._id,
        level: taxonomy.level._id,
        ...content,
        status: payload.status || existing.status,
        version: nextVersion,
        updatedBy: adminId,
      },
    },
    { new: true, runValidators: true },
  )
  await createVersion(question, adminId, reason)
  return getQuestion(id)
}

export async function duplicateQuestion(id, adminId) {
  const question = await Question.findById(id).lean()
  if (!question) throw ApiError.notFound('Question not found.')
  const copy = await Question.create({
    ...snapshotOf(question),
    institute: question.institute,
    text: `${question.text} (copy)`,
    status: 'draft',
    version: 1,
    usageCount: 0,
    createdBy: adminId,
    updatedBy: adminId,
  })
  await createVersion(copy, adminId, 'Question duplicated')
  return getQuestion(copy._id)
}

export async function setQuestionStatus(id, status, adminId) {
  if (!['draft', 'published', 'archived'].includes(status)) throw ApiError.badRequest('Invalid question status.')
  const question = await Question.findByIdAndUpdate(
    id,
    {
      $set: {
        status,
        archivedAt: status === 'archived' ? new Date() : null,
        updatedBy: adminId,
      },
    },
    { new: true, runValidators: true },
  )
  if (!question) throw ApiError.notFound('Question not found.')
  return getQuestion(id)
}

export async function listQuestionVersions(id) {
  const versions = await QuestionVersion.find({ question: id }).sort({ version: -1 }).lean()
  return versions.map((version) => ({
    id: version._id.toString(),
    version: version.version,
    reason: version.reason,
    createdAt: version.createdAt,
    snapshot: version.snapshot,
  }))
}

export async function saveQuestionMedia(questionId, file, adminId) {
  const question = await Question.findById(questionId).lean()
  if (!question) throw ApiError.notFound('Question not found.')
  if (!file?.buffer?.length) throw ApiError.badRequest('Choose an image file to upload.')
  if (file.size > env.MAX_UPLOAD_MB * 1024 * 1024) {
    throw ApiError.badRequest(`Images must be smaller than ${env.MAX_UPLOAD_MB}MB.`)
  }
  const detected = await fileTypeFromBuffer(file.buffer)
  if (!detected || !ALLOWED_IMAGE_TYPES.has(detected.mime)) {
    throw ApiError.badRequest('Upload a PNG, JPEG or WebP image.')
  }

  const directory = path.resolve(env.UPLOAD_DIR, 'questions')
  await fs.mkdir(directory, { recursive: true })
  const filename = `${randomUUID()}.${detected.ext}`
  const storageKey = path.posix.join('questions', filename)
  await fs.writeFile(path.join(directory, filename), file.buffer)

  try {
    const asset = await MediaAsset.create({
      question: questionId,
      filename,
      originalName: file.originalname,
      mime: detected.mime,
      size: file.size,
      storageKey,
      uploadedBy: adminId,
    })
    return {
      id: asset._id.toString(),
      originalName: asset.originalName,
      mime: asset.mime,
      size: asset.size,
      createdAt: asset.createdAt,
    }
  } catch (error) {
    await fs.unlink(path.join(directory, filename)).catch(() => {})
    throw error
  }
}

export async function getMediaPath(questionId, mediaId) {
  const asset = await MediaAsset.findOne({ _id: mediaId, question: questionId }).lean()
  if (!asset) throw ApiError.notFound('Media not found.')
  const absolute = path.resolve(env.UPLOAD_DIR, asset.storageKey)
  const root = path.resolve(env.UPLOAD_DIR)
  if (!absolute.startsWith(root)) throw ApiError.forbidden('Invalid media path.')
  return { asset, absolute }
}

export async function removeQuestionMedia(questionId, mediaId) {
  const asset = await MediaAsset.findOneAndDelete({ _id: mediaId, question: questionId }).lean()
  if (!asset) throw ApiError.notFound('Media not found.')
  await fs.unlink(path.resolve(env.UPLOAD_DIR, asset.storageKey)).catch(() => {})
  return { removed: true }
}

export async function importQuestions(text, adminId) {
  const rows = parseCsv(text)
  const institute = await getInstituteId()
  const result = { created: 0, skipped: 0, errors: [] }

  for (const [index, row] of rows.entries()) {
    const line = index + 2
    try {
      const course = await Course.findOne({ code: String(row.courseCode || '').toUpperCase(), status: 'active' }).lean()
      if (!course) throw new Error(`Unknown courseCode "${row.courseCode}".`)
      const subject = await Subject.findOne({
        course: course._id,
        code: String(row.subjectCode || '').toUpperCase(),
        status: 'active',
      }).lean()
      if (!subject) throw new Error(`Unknown subjectCode "${row.subjectCode}".`)
      const topic = await Topic.findOne({
        subject: subject._id,
        code: String(row.topicCode || '').toUpperCase(),
        status: 'active',
      }).lean()
      if (!topic) throw new Error(`Unknown topicCode "${row.topicCode}".`)
      const level = await Level.findOne({
        institute,
        code: String(row.levelCode || '').toUpperCase(),
        status: 'active',
      }).lean()
      if (!level) throw new Error(`Unknown levelCode "${row.levelCode}".`)

      const options = ['optionA', 'optionB', 'optionC', 'optionD', 'optionE', 'optionF']
        .map((key) => row[key])
        .filter((value) => value !== undefined && value !== null && String(value).trim() !== '')
      const type = normaliseType(row.type)
      let correct = []
      let answerText = ''
      if (type === 'single_choice' || type === 'multiple_select') {
        correct = String(row.correct || '')
          .split(/[,|]/)
          .map((value) => value.trim())
          .filter(Boolean)
          .map((value) => {
            const letter = value.toUpperCase()
            const index = letter.charCodeAt(0) - 65
            if (letter.length === 1 && index >= 0 && index < options.length) return index
            return Number(value) - 1
          })
          .filter((value) => Number.isInteger(value) && value >= 0 && value < options.length)
      } else if (type === 'true_false') {
        const value = String(row.correct || '').trim().toLowerCase()
        if (value === 'true' || value === 'a' || value === '1') correct = [0]
        if (value === 'false' || value === 'b' || value === '2') correct = [1]
      } else if (type === 'short_answer') {
        answerText = String(row.correct || row.answerText || '').trim()
      }

      const duplicate = await Question.findOne({ institute, course: course._id, text: String(row.text || '').trim() }).lean()
      if (duplicate) {
        result.skipped += 1
        result.errors.push({ line, message: 'A question with the same text already exists for this course.' })
        continue
      }

      await createQuestion(
        {
          courseId: course._id,
          subjectId: subject._id,
          topicId: topic._id,
          levelId: level._id,
          type: row.type,
          text: row.text,
          options,
          correct,
          answerText,
          marks: Number(row.marks) || 4,
          negativeMarks: row.negativeMarks || row.negative || 0,
          explanation: row.explanation,
          tags: row.tags,
          status: row.status === 'published' ? 'published' : 'draft',
        },
        adminId,
      )
      result.created += 1
    } catch (error) {
      result.skipped += 1
      result.errors.push({ line, message: error.message })
    }
  }

  return result
}

export function questionImportTemplate() {
  return [
    'courseCode,subjectCode,topicCode,levelCode,type,text,optionA,optionB,optionC,optionD,correct,negativeMarks,explanation,tags',
    'PHY,PHY-KIN,KIN,INTERMEDIATE,single_choice,"A body accelerates at 4 m/s² for 5 s. What is its final velocity?",10 m/s,16 m/s,20 m/s,24 m/s,C,1,Use v = u + at,motion',
  ].join('\r\n')
}

export async function academicOptions() {
  const institute = await getInstituteId()
  const [courses, subjects, topics, levels, batches] = await Promise.all([
    Course.find({ institute, status: 'active' }).sort({ name: 1 }).lean(),
    Subject.find({ status: 'active' }).populate('course', 'code name').sort({ name: 1 }).lean(),
    Topic.find({ status: 'active' }).populate('subject', 'code name').sort({ name: 1 }).lean(),
    Level.find({ institute, status: 'active' }).sort({ order: 1, name: 1 }).lean(),
    Batch.find({ institute, status: 'active' }).populate('course', 'code name').sort({ name: 1 }).lean(),
  ])
  return {
    courses: courses.map(refJson),
    subjects: subjects.map((subject) => ({ ...refJson(subject), course: refJson(subject.course) })),
    topics: topics.map((topic) => ({ ...refJson(topic), subject: refJson(topic.subject) })),
    levels: levels.map((level) => ({
      ...refJson(level),
      order: level.order,
      progressionOrder: level.progressionOrder ?? null,
    })),
    batches: batches.map((batch) => ({ ...refJson(batch), course: refJson(batch.course) })),
  }
}
