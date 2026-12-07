import { randomUUID } from 'node:crypto'
import { ApiError } from '../lib/ApiError.js'
import { paginationMeta } from '../lib/pagination.js'
import { createRandom, shuffle } from '../lib/seededRandom.js'
import { Assignment } from '../models/Assignment.js'
import { Course } from '../models/Course.js'
import { Level } from '../models/Level.js'
import { Question } from '../models/Question.js'
import { Subject } from '../models/Subject.js'
import { Test } from '../models/Test.js'
import { TestVersion } from '../models/TestVersion.js'
import { getInstituteId } from './academic.service.js'
import { recordAudit } from './audit.service.js'

const refJson = (doc) =>
  doc ? { id: doc._id?.toString() || String(doc), code: doc.code || '', name: doc.name || '' } : null

const plainRules = (rules) => (rules?.toObject ? rules.toObject() : { ...(rules || {}) })

function selectionJson(selection = {}) {
  return {
    mode: selection.mode || 'manual',
    questionIds: (selection.questionIds || []).map((id) => id.toString()),
    pools: (selection.pools || []).map((pool) => ({
      course: pool.course?.toString() || null,
      subject: pool.subject?.toString() || null,
      topic: pool.topic?.toString() || null,
      level: pool.level?.toString() || null,
      type: pool.type || null,
      count: pool.count,
    })),
  }
}

function selectionCount(selection = {}) {
  if ((selection.mode || 'manual') === 'random') {
    return (selection.pools || []).reduce((sum, pool) => sum + (Number(pool.count) || 0), 0)
  }
  return (selection.questionIds || []).length
}

export function testJson(doc) {
  const selection = selectionJson(doc.selection)
  return {
    id: doc._id.toString(),
    title: doc.title,
    description: doc.description,
    instructions: doc.instructions,
    course: refJson(doc.course),
    subject: refJson(doc.subject),
    level: refJson(doc.level),
    status: doc.status,
    rules: plainRules(doc.rules),
    selection,
    questionCount: doc.status === 'published' ? doc.totalQuestions : selectionCount(selection),
    totalQuestions: doc.totalQuestions,
    totalMarks: doc.totalMarks,
    passMarks: doc.passMarks,
    publishedVersion: doc.publishedVersionNumber || null,
    publishedVersionId: doc.publishedVersion?._id?.toString?.() || doc.publishedVersion?.toString?.() || null,
    publishedAt: doc.publishedAt,
    archivedAt: doc.archivedAt,
    leaderboardPublishedAt: doc.leaderboardPublishedAt || null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

async function loadTest(id) {
  const institute = await getInstituteId()
  const test = await Test.findOne({ _id: id, institute })
    .populate('course', 'code name')
    .populate('subject', 'code name')
    .populate('level', 'code name')
  if (!test) throw ApiError.notFound('Test not found.')
  return test
}

async function validateTaxonomy({ courseId, subjectId, levelId }) {
  const institute = await getInstituteId()
  const course = await Course.findOne({ _id: courseId, institute, status: 'active' }).lean()
  if (!course) throw ApiError.notFound('Course not found.')
  let subject = null
  let level = null
  if (subjectId) {
    subject = await Subject.findOne({ _id: subjectId, course: course._id, status: 'active' }).lean()
    if (!subject) throw ApiError.notFound('Subject not found for this course.')
  }
  if (levelId) {
    level = await Level.findOne({ _id: levelId, institute, status: 'active' }).lean()
    if (!level) throw ApiError.notFound('Level not found.')
  }
  return { course, subject, level }
}

function normaliseSelection(payload = {}) {
  if (!payload.mode || payload.mode === 'manual') {
    const questionIds = [...new Set((payload.questionIds || []).map((id) => String(id)))]
    return { mode: 'manual', questionIds, pools: [] }
  }
  const pools = (payload.pools || []).map((pool) => ({
    course: pool.courseId || pool.course || null,
    subject: pool.subjectId || pool.subject || null,
    topic: pool.topicId || pool.topic || null,
    level: pool.levelId || pool.level || null,
    type: pool.type || null,
    count: Number(pool.count),
  }))
  if (!pools.length) throw ApiError.badRequest('Add at least one random selection pool.')
  return { mode: 'random', questionIds: [], pools }
}

async function validateManualQuestions(test) {
  const ids = (test.selection?.questionIds || []).map(String)
  if (!ids.length) return
  const institute = await getInstituteId()
  const count = await Question.countDocuments({
    _id: { $in: ids },
    institute,
    course: test.course?._id || test.course,
    status: 'published',
  })
  if (count !== ids.length) {
    throw ApiError.badRequest('Some selected questions are unavailable, unpublished or outside the test course.')
  }
}

async function resolveQuestions(test, seed = `selection:${test._id}`) {
  const selection = test.selection || {}
  const mode = selection.mode || 'manual'
  const chosen = []

  if (mode === 'manual') {
    const ids = (selection.questionIds || []).map(String)
    if (!ids.length) throw ApiError.badRequest('Select at least one question before publishing.')
    const institute = await getInstituteId()
    const docs = await Question.find({
      _id: { $in: ids },
      institute,
      course: test.course?._id || test.course,
      status: 'published',
    }).lean()
    const byId = new Map(docs.map((doc) => [doc._id.toString(), doc]))
    for (const id of ids) {
      const doc = byId.get(id)
      if (!doc) {
        throw ApiError.badRequest('Some selected questions are unavailable, unpublished or outside the test course.')
      }
      chosen.push(doc)
    }
  } else {
    const random = createRandom(seed)
    const institute = await getInstituteId()
    const used = new Set()
    for (const pool of selection.pools || []) {
      const filter = {
        institute,
        status: 'published',
        course: pool.course || test.course?._id || test.course,
      }
      if (pool.subject) filter.subject = pool.subject
      if (pool.topic) filter.topic = pool.topic
      if (pool.level) filter.level = pool.level
      if (pool.type) filter.type = pool.type
      const candidates = await Question.find(filter).select('_id').lean()
      const available = shuffle(
        candidates.map((doc) => doc._id.toString()).filter((id) => !used.has(id)),
        random,
      )
      if (available.length < pool.count) {
        throw ApiError.badRequest(
          `A random pool only has ${available.length} available question${available.length === 1 ? '' : 's'} but requests ${pool.count}.`,
        )
      }
      const picked = available.slice(0, pool.count)
      picked.forEach((id) => used.add(id))
      const docs = await Question.find({ _id: { $in: picked } }).lean()
      const byId = new Map(docs.map((doc) => [doc._id.toString(), doc]))
      picked.forEach((id) => chosen.push(byId.get(id)))
    }
  }

  if (!chosen.length) throw ApiError.badRequest('A test needs at least one question before publishing.')
  return chosen
}

function snapshotQuestion(question, random, shuffleOptions) {
  let options = [...(question.options || [])]
  let correct = [...(question.correct || [])]
  if (shuffleOptions && options.length > 1) {
    const order = shuffle(
      options.map((_, index) => index),
      random,
    )
    options = order.map((index) => question.options[index])
    correct = correct.map((index) => order.indexOf(index)).sort((left, right) => left - right)
  }
  return {
    question: question._id.toString(),
    questionVersion: question.version,
    type: question.type,
    text: question.text,
    options,
    correct,
    answerText: question.answerText || '',
    topic: question.topic?.toString?.() || question.topic || null,
    marks: question.marks,
    negativeMarks: question.negativeMarks || 0,
    explanation: question.explanation || '',
    tags: question.tags || [],
  }
}

async function buildSnapshot(test, seed) {
  const random = createRandom(seed)
  const rules = plainRules(test.rules)
  let questions = await resolveQuestions(test, seed)
  if (rules.shuffleQuestions) questions = shuffle(questions, random)
  const snapshotQuestions = questions.map((question) =>
    snapshotQuestion(question, random, Boolean(rules.shuffleOptions)),
  )
  const totalMarks = snapshotQuestions.reduce((sum, question) => sum + Number(question.marks || 0), 0)
  return {
    testId: test._id.toString(),
    title: test.title,
    description: test.description,
    instructions: test.instructions,
    course: test.course?._id?.toString?.() || String(test.course),
    subject: test.subject?._id?.toString?.() || test.subject?.toString?.() || null,
    level: test.level?._id?.toString?.() || test.level?.toString?.() || null,
    rules,
    seed,
    questions: snapshotQuestions,
    totalQuestions: snapshotQuestions.length,
    totalMarks,
    passMarks: Math.ceil((totalMarks * rules.passPercent) / 100),
    generatedAt: new Date(),
  }
}

export async function listTests(query = {}) {
  const institute = await getInstituteId()
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1)
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20))
  const filter = { institute }
  if (query.status && query.status !== 'all') filter.status = query.status
  if (query.courseId) filter.course = query.courseId
  if (query.q) {
    filter.title = new RegExp(String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
  }
  const total = await Test.countDocuments(filter)
  const docs = await Test.find(filter)
    .populate('course', 'code name')
    .populate('subject', 'code name')
    .populate('level', 'code name')
    .sort({ updatedAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean()
  return {
    tests: docs.map(testJson),
    pagination: paginationMeta(total, page, limit),
  }
}

export async function getTest(id) {
  const test = await loadTest(id)
  const data = testJson(test)
  if (data.selection.mode === 'manual' && data.selection.questionIds.length) {
    const questions = await Question.find({ _id: { $in: data.selection.questionIds } })
      .populate('subject', 'code name')
      .populate('topic', 'code name')
      .populate('level', 'code name')
      .select('text type marks version status subject topic level')
      .lean()
    const byId = new Map(questions.map((question) => [question._id.toString(), question]))
    data.questionSummaries = data.selection.questionIds
      .map((questionId) => byId.get(questionId))
      .filter(Boolean)
      .map((question) => ({
        id: question._id.toString(),
        text: question.text,
        type: question.type,
        marks: question.marks,
        version: question.version,
        status: question.status,
        subject: refJson(question.subject),
        topic: refJson(question.topic),
        level: refJson(question.level),
      }))
  } else {
    data.questionSummaries = []
  }
  data.versionsCount = await TestVersion.countDocuments({ test: test._id })
  return data
}

export async function createTest(payload, adminId) {
  const institute = await getInstituteId()
  const taxonomy = await validateTaxonomy(payload)
  const selection = normaliseSelection(payload.selection || {})
  if (selection.mode === 'manual' && selection.questionIds.length) {
    const count = await Question.countDocuments({
      _id: { $in: selection.questionIds },
      institute,
      course: taxonomy.course._id,
      status: 'published',
    })
    if (count !== selection.questionIds.length) {
      throw ApiError.badRequest('Some selected questions are unavailable, unpublished or outside the test course.')
    }
  }
  const test = await Test.create({
    institute,
    title: payload.title,
    description: payload.description,
    instructions: payload.instructions,
    course: taxonomy.course._id,
    subject: taxonomy.subject?._id || null,
    level: taxonomy.level?._id || null,
    status: 'draft',
    rules: payload.rules || {},
    selection,
    createdBy: adminId,
    updatedBy: adminId,
  })
  await recordAudit({
    institute,
    actor: adminId,
    action: 'test.created',
    entityType: 'Test',
    entityId: test._id,
    metadata: { title: test.title, selectionMode: selection.mode },
  })
  return getTest(test._id)
}

export async function updateTest(id, payload, adminId) {
  const test = await loadTest(id)
  if (test.status === 'archived') throw ApiError.badRequest('Archived tests cannot be edited.')
  const wasPublished = test.status === 'published'

  const patch = { updatedBy: adminId }
  for (const field of ['title', 'description', 'instructions']) {
    if (payload[field] !== undefined) patch[field] = payload[field]
  }
  if (payload.courseId || payload.subjectId !== undefined || payload.levelId !== undefined) {
    const taxonomy = await validateTaxonomy({
      courseId: payload.courseId || test.course._id,
      subjectId: payload.subjectId !== undefined ? payload.subjectId : test.subject?._id,
      levelId: payload.levelId !== undefined ? payload.levelId : test.level?._id,
    })
    patch.course = taxonomy.course._id
    patch.subject = taxonomy.subject?._id || null
    patch.level = taxonomy.level?._id || null
  }
  if (payload.rules) {
    patch.rules = { ...plainRules(test.rules), ...payload.rules }
  }
  if (payload.selection) {
    patch.selection = normaliseSelection(payload.selection)
    const draft = { selection: patch.selection, course: patch.course || test.course._id }
    if (draft.selection.mode === 'manual') await validateManualQuestions(draft)
  }

  const updated = await Test.findByIdAndUpdate(id, { $set: patch }, { new: true, runValidators: true })
  let versionNumber = null

  if (wasPublished) {
    // Editing a published test creates a new immutable version. Existing
    // assignments and attempts stay pinned to the version they started with.
    const currentVersion = updated.publishedVersion
      ? await TestVersion.findById(updated.publishedVersion).lean()
      : null
    const seed = currentVersion?.snapshot?.seed || randomUUID()
    const snapshot = await buildSnapshot(updated, seed)
    const lastVersion = await TestVersion.findOne({ test: updated._id }).sort({ version: -1 }).lean()
    versionNumber = (lastVersion?.version || 0) + 1
    snapshot.version = versionNumber
    const version = await TestVersion.create({
      test: updated._id,
      version: versionNumber,
      snapshot,
      reason: 'Test updated',
      createdBy: adminId,
    })
    updated.publishedVersion = version._id
    updated.publishedVersionNumber = versionNumber
    updated.publishedAt = new Date()
    updated.totalQuestions = snapshot.totalQuestions
    updated.totalMarks = snapshot.totalMarks
    updated.passMarks = snapshot.passMarks
    updated.updatedBy = adminId
    await updated.save()
  }

  await recordAudit({
    institute: test.institute,
    actor: adminId,
    action: 'test.updated',
    entityType: 'Test',
    entityId: updated._id,
    metadata: {
      fields: Object.keys(patch).filter((field) => field !== 'updatedBy'),
      ...(versionNumber
        ? {
            version: versionNumber,
            totalQuestions: updated.totalQuestions,
            totalMarks: updated.totalMarks,
          }
        : {}),
    },
  })
  return getTest(id)
}

export async function publishTest(id, adminId, requestId = '') {
  const test = await loadTest(id)
  if (test.status === 'published') throw ApiError.conflict('This test is already published.')
  if (test.status === 'archived') throw ApiError.badRequest('Archived tests cannot be published.')

  const seed = randomUUID()
  const snapshot = await buildSnapshot(test, seed)
  const lastVersion = await TestVersion.findOne({ test: test._id }).sort({ version: -1 }).lean()
  const versionNumber = (lastVersion?.version || 0) + 1
  snapshot.version = versionNumber

  const version = await TestVersion.create({
    test: test._id,
    version: versionNumber,
    snapshot,
    reason: 'Test published',
    createdBy: adminId,
  })

  test.status = 'published'
  test.publishedVersion = version._id
  test.publishedVersionNumber = versionNumber
  test.publishedAt = new Date()
  test.archivedAt = null
  test.totalQuestions = snapshot.totalQuestions
  test.totalMarks = snapshot.totalMarks
  test.passMarks = snapshot.passMarks
  test.updatedBy = adminId
  await test.save()

  await recordAudit({
    institute: test.institute,
    actor: adminId,
    action: 'test.published',
    entityType: 'Test',
    entityId: test._id,
    reason: 'Published to the question snapshot',
    metadata: {
      version: versionNumber,
      totalQuestions: snapshot.totalQuestions,
      totalMarks: snapshot.totalMarks,
      seed,
    },
    requestId,
  })

  return { test: await getTest(id), version: versionNumber, snapshot }
}

export async function unpublishTest(id, adminId) {
  const test = await loadTest(id)
  if (test.status !== 'published') throw ApiError.badRequest('Only published tests can be unpublished.')
  const assignments = await Assignment.countDocuments({ test: test._id })
  if (assignments > 0) {
    throw ApiError.conflict('Cancel existing assignments before unpublishing this test.')
  }
  test.status = 'draft'
  test.publishedVersion = null
  test.publishedVersionNumber = 0
  test.publishedAt = null
  test.updatedBy = adminId
  await test.save()
  await recordAudit({
    institute: test.institute,
    actor: adminId,
    action: 'test.unpublished',
    entityType: 'Test',
    entityId: test._id,
  })
  return getTest(id)
}

export async function duplicateTest(id, adminId) {
  const test = await loadTest(id)
  const institute = await getInstituteId()
  const copy = await Test.create({
    institute,
    title: `${test.title} (copy)`,
    description: test.description,
    instructions: test.instructions,
    course: test.course._id,
    subject: test.subject?._id || null,
    level: test.level?._id || null,
    status: 'draft',
    rules: plainRules(test.rules),
    selection: selectionJson(test.selection),
    createdBy: adminId,
    updatedBy: adminId,
  })
  await recordAudit({
    institute,
    actor: adminId,
    action: 'test.duplicated',
    entityType: 'Test',
    entityId: copy._id,
    metadata: { sourceTestId: test._id.toString() },
  })
  return getTest(copy._id)
}

export async function archiveTest(id, adminId) {
  const test = await loadTest(id)
  if (test.status === 'archived') return getTest(id)
  const activeAssignments = await Assignment.countDocuments({ test: test._id, cancelledAt: null })
  if (activeAssignments > 0) {
    throw ApiError.conflict('Cancel active assignments before archiving this test.')
  }
  test.status = 'archived'
  test.archivedAt = new Date()
  test.updatedBy = adminId
  await test.save()
  await recordAudit({
    institute: test.institute,
    actor: adminId,
    action: 'test.archived',
    entityType: 'Test',
    entityId: test._id,
  })
  return getTest(id)
}

export async function previewTest(id) {
  const test = await loadTest(id)
  if (test.publishedVersion) {
    const version = await TestVersion.findById(test.publishedVersion).lean()
    if (!version) throw ApiError.notFound('Published snapshot not found.')
    return {
      test: testJson(test),
      source: 'published_snapshot',
      version: version.version,
      snapshot: version.snapshot,
      questions: version.snapshot.questions,
    }
  }
  const snapshot = await buildSnapshot(test, `preview:${test._id}`)
  return {
    test: testJson(test),
    source: 'draft_preview',
    version: null,
    snapshot,
    questions: snapshot.questions,
  }
}

export async function listTestVersions(id) {
  const test = await loadTest(id)
  const versions = await TestVersion.find({ test: test._id }).sort({ version: -1 }).lean()
  return versions.map((version) => ({
    id: version._id.toString(),
    version: version.version,
    reason: version.reason,
    questionCount: version.snapshot.totalQuestions,
    totalMarks: version.snapshot.totalMarks,
    seed: version.snapshot.seed,
    createdAt: version.createdAt,
    snapshot: version.snapshot,
  }))
}
