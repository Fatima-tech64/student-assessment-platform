import { ApiError } from '../lib/ApiError.js'
import { Batch } from '../models/Batch.js'
import { Course } from '../models/Course.js'
import { Institute } from '../models/Institute.js'
import { Level } from '../models/Level.js'
import { StudentProfile } from '../models/StudentProfile.js'
import { Subject } from '../models/Subject.js'
import { Topic } from '../models/Topic.js'

export async function getInstituteId() {
  const institute = await Institute.findOne({ status: 'active' }).select('_id').lean()
  if (!institute) throw ApiError.notFound('Institute profile is not configured. Run the seed script.')
  return institute._id
}

const ref = (doc) => (doc ? { id: doc._id.toString(), code: doc.code, name: doc.name, status: doc.status } : null)

export const courseJson = (doc) => ({
  id: doc._id.toString(),
  code: doc.code,
  name: doc.name,
  description: doc.description,
  status: doc.status,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
})

export const subjectJson = (doc) => ({
  id: doc._id.toString(),
  course: doc.course?._id ? ref(doc.course) : doc.course?.toString(),
  code: doc.code,
  name: doc.name,
  description: doc.description,
  status: doc.status,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
})

export const topicJson = (doc) => ({
  id: doc._id.toString(),
  subject: doc.subject?._id ? ref(doc.subject) : doc.subject?.toString(),
  code: doc.code,
  name: doc.name,
  order: doc.order,
  status: doc.status,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
})

export const levelJson = (doc) => ({
  id: doc._id.toString(),
  code: doc.code,
  name: doc.name,
  order: doc.order,
  progressionOrder: doc.progressionOrder ?? null,
  status: doc.status,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
})

export const batchJson = (doc, studentCount = 0) => ({
  id: doc._id.toString(),
  code: doc.code,
  name: doc.name,
  course: doc.course?._id ? ref(doc.course) : doc.course?.toString(),
  mentor: doc.mentor
    ? { id: doc.mentor._id?.toString(), name: doc.mentor.name, email: doc.mentor.email }
    : null,
  academicYear: doc.academicYear,
  capacity: doc.capacity,
  schedule: doc.schedule,
  studentCount,
  status: doc.status,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
})

export async function listCourses(query = {}) {
  const institute = await getInstituteId()
  const filter = { institute }
  if (query.status && query.status !== 'all') filter.status = query.status
  const docs = await Course.find(filter).sort({ name: 1 }).lean()
  return docs.map(courseJson)
}

export async function createCourse(payload) {
  const institute = await getInstituteId()
  const course = await Course.create({
    institute,
    code: payload.code,
    name: payload.name,
    description: payload.description,
    status: payload.status || 'active',
  })
  return courseJson(course.toObject())
}

export async function updateCourse(id, payload) {
  const institute = await getInstituteId()
  const course = await Course.findOneAndUpdate(
    { _id: id, institute },
    { $set: payload },
    { new: true, runValidators: true },
  ).lean()
  if (!course) throw ApiError.notFound('Course not found.')
  return courseJson(course)
}

export async function listSubjects(query = {}) {
  const institute = await getInstituteId()
  const courseFilter = { institute }
  if (query.status && query.status !== 'all') courseFilter.status = query.status
  const courseIds = await Course.find(courseFilter).distinct('_id')
  const filter = { course: { $in: courseIds } }
  if (query.courseId) filter.course = query.courseId
  if (query.status && query.status !== 'all') filter.status = query.status
  const docs = await Subject.find(filter).populate('course').sort({ name: 1 }).lean()
  return docs.map(subjectJson)
}

export async function createSubject(payload) {
  const institute = await getInstituteId()
  const course = await Course.findOne({ _id: payload.courseId, institute, status: 'active' }).lean()
  if (!course) throw ApiError.notFound('Course not found.')
  const subject = await Subject.create({
    course: course._id,
    code: payload.code,
    name: payload.name,
    description: payload.description,
    status: payload.status || 'active',
  })
  const populated = await Subject.findById(subject._id).populate('course').lean()
  return subjectJson(populated)
}

export async function updateSubject(id, payload) {
  const institute = await getInstituteId()
  const existing = await Subject.findById(id).populate('course').lean()
  if (!existing || String(existing.course?.institute) !== String(institute)) {
    throw ApiError.notFound('Subject not found.')
  }
  const patch = { ...payload }
  if (payload.courseId) {
    const course = await Course.findOne({ _id: payload.courseId, institute, status: 'active' }).lean()
    if (!course) throw ApiError.notFound('Course not found.')
    patch.course = course._id
    delete patch.courseId
  }
  const subject = await Subject.findByIdAndUpdate(id, { $set: patch }, { new: true, runValidators: true })
    .populate('course')
    .lean()
  return subjectJson(subject)
}

export async function listTopics(query = {}) {
  const institute = await getInstituteId()
  const courseIds = await Course.find({ institute }).distinct('_id')
  const subjectIds = await Subject.find({ course: { $in: courseIds } }).distinct('_id')
  const filter = { subject: { $in: subjectIds } }
  if (query.subjectId) filter.subject = query.subjectId
  if (query.status && query.status !== 'all') filter.status = query.status
  const docs = await Topic.find(filter).populate('subject').sort({ order: 1, name: 1 }).lean()
  return docs.map(topicJson)
}

export async function createTopic(payload) {
  const institute = await getInstituteId()
  const subject = await Subject.findById(payload.subjectId).populate('course').lean()
  if (!subject || String(subject.course?.institute) !== String(institute)) {
    throw ApiError.notFound('Subject not found.')
  }
  const topic = await Topic.create({
    subject: subject._id,
    code: payload.code,
    name: payload.name,
    order: payload.order || 0,
    status: payload.status || 'active',
  })
  const populated = await Topic.findById(topic._id).populate('subject').lean()
  return topicJson(populated)
}

export async function updateTopic(id, payload) {
  const institute = await getInstituteId()
  const existing = await Topic.findById(id).populate({ path: 'subject', populate: 'course' }).lean()
  if (!existing || String(existing.subject?.course?.institute) !== String(institute)) {
    throw ApiError.notFound('Topic not found.')
  }
  const patch = { ...payload }
  if (payload.subjectId) {
    const subject = await Subject.findById(payload.subjectId).populate('course').lean()
    if (!subject || String(subject.course?.institute) !== String(institute)) {
      throw ApiError.notFound('Subject not found.')
    }
    patch.subject = subject._id
    delete patch.subjectId
  }
  const topic = await Topic.findByIdAndUpdate(id, { $set: patch }, { new: true, runValidators: true })
    .populate('subject')
    .lean()
  return topicJson(topic)
}

export async function listLevels(query = {}) {
  const institute = await getInstituteId()
  const filter = { institute }
  if (query.status && query.status !== 'all') filter.status = query.status
  const docs = await Level.find(filter).sort({ order: 1, name: 1 }).lean()
  return docs.map(levelJson)
}

export async function createLevel(payload) {
  const institute = await getInstituteId()
  const level = await Level.create({
    institute,
    code: payload.code,
    name: payload.name,
    order: payload.order || 0,
    progressionOrder: payload.progressionOrder,
    status: payload.status || 'active',
  })
  return levelJson(level.toObject())
}

export async function updateLevel(id, payload) {
  const institute = await getInstituteId()
  const level = await Level.findOneAndUpdate(
    { _id: id, institute },
    { $set: payload },
    { new: true, runValidators: true },
  ).lean()
  if (!level) throw ApiError.notFound('Level not found.')
  return levelJson(level)
}

export async function listBatches(query = {}) {
  const institute = await getInstituteId()
  const filter = { institute }
  if (query.courseId) filter.course = query.courseId
  if (query.status && query.status !== 'all') filter.status = query.status
  const docs = await Batch.find(filter).populate('course').populate('mentor', 'name email').sort({ name: 1 }).lean()
  const counts = await StudentProfile.aggregate([
    { $match: { batch: { $in: docs.map((doc) => doc._id) } } },
    { $group: { _id: '$batch', count: { $sum: 1 } } },
  ])
  const countMap = new Map(counts.map((entry) => [String(entry._id), entry.count]))
  return docs.map((doc) => batchJson(doc, countMap.get(String(doc._id)) || 0))
}

export async function createBatch(payload) {
  const institute = await getInstituteId()
  const course = await Course.findOne({ _id: payload.courseId, institute, status: 'active' }).lean()
  if (!course) throw ApiError.notFound('Course not found.')
  const batch = await Batch.create({
    institute,
    code: payload.code,
    name: payload.name,
    course: course._id,
    mentor: payload.mentorId || null,
    academicYear: payload.academicYear,
    capacity: payload.capacity || 40,
    schedule: payload.schedule,
    status: payload.status || 'active',
  })
  const populated = await Batch.findById(batch._id).populate('course').populate('mentor', 'name email').lean()
  return batchJson(populated, 0)
}

export async function updateBatch(id, payload) {
  const institute = await getInstituteId()
  const existing = await Batch.findOne({ _id: id, institute }).lean()
  if (!existing) throw ApiError.notFound('Batch not found.')
  const patch = { ...payload }
  if (payload.courseId) {
    const course = await Course.findOne({ _id: payload.courseId, institute, status: 'active' }).lean()
    if (!course) throw ApiError.notFound('Course not found.')
    patch.course = course._id
    delete patch.courseId
  }
  if (payload.mentorId !== undefined) {
    patch.mentor = payload.mentorId || null
    delete patch.mentorId
  }
  const batch = await Batch.findByIdAndUpdate(id, { $set: patch }, { new: true, runValidators: true })
    .populate('course')
    .populate('mentor', 'name email')
    .lean()
  const count = await StudentProfile.countDocuments({ batch: id })
  return batchJson(batch, count)
}

export async function getBatchRoster(id) {
  const institute = await getInstituteId()
  const batch = await Batch.findOne({ _id: id, institute }).populate('course').lean()
  if (!batch) throw ApiError.notFound('Batch not found.')
  const profiles = await StudentProfile.find({ batch: id }).populate('user', 'name email studentId status initials').lean()
  return {
    batch: batchJson(batch, profiles.length),
    students: profiles.map((profile) => ({
      profileId: profile._id.toString(),
      userId: profile.user?._id?.toString(),
      name: profile.user?.name,
      email: profile.user?.email,
      studentId: profile.user?.studentId,
      status: profile.user?.status,
      initials: profile.user?.initials,
      joinedAt: profile.joinedAt,
    })),
  }
}

export function academicRefJson(doc) {
  return ref(doc)
}
