import mongoose from 'mongoose'

const notificationSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ['pending', 'sent', 'failed', 'skipped', 'not_configured'],
      default: 'pending',
    },
    attemptedAt: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    error: { type: String, trim: true, maxlength: 1000, default: '' },
    messageId: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { _id: false },
)

const levelProgressionRequestSchema = new mongoose.Schema(
  {
    institute: { type: mongoose.Schema.Types.ObjectId, ref: 'Institute', required: true, index: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    studentProfile: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentProfile', default: null },
    studentId: { type: String, trim: true, maxlength: 40, default: '' },
    studentName: { type: String, trim: true, maxlength: 120, required: true },
    studentEmail: { type: String, trim: true, lowercase: true, maxlength: 180, required: true },
    completedLevel: { type: mongoose.Schema.Types.ObjectId, ref: 'Level', required: true, index: true },
    completedLevelName: { type: String, trim: true, maxlength: 80, default: '' },
    completedLevelOrder: { type: Number, min: 1, required: true },
    requestedLevel: { type: mongoose.Schema.Types.ObjectId, ref: 'Level', required: true, index: true },
    requestedLevelName: { type: String, trim: true, maxlength: 80, default: '' },
    requestedLevelOrder: { type: Number, min: 1, required: true },
    assessment: { type: mongoose.Schema.Types.ObjectId, ref: 'Test', required: true, index: true },
    assessmentName: { type: String, trim: true, maxlength: 160, required: true },
    assignment: { type: mongoose.Schema.Types.ObjectId, ref: 'Assignment', default: null },
    attempt: { type: mongoose.Schema.Types.ObjectId, ref: 'Attempt', default: null },
    result: { type: mongoose.Schema.Types.ObjectId, ref: 'Result', required: true, unique: true },
    score: { type: Number, default: 0 },
    totalMarks: { type: Number, default: 0, min: 0 },
    percentage: { type: Number, default: 0, min: 0, max: 100 },
    completionStatus: { type: String, enum: ['Completed'], default: 'Completed' },
    completionDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
      index: true,
    },
    rejectionReason: { type: String, trim: true, maxlength: 1000, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    adminNotification: { type: notificationSchema, default: () => ({}) },
    studentNotification: { type: notificationSchema, default: () => ({}) },
    dedupeKey: { type: String, required: true, unique: true, select: false },
  },
  { timestamps: true, versionKey: false },
)

levelProgressionRequestSchema.index({ institute: 1, status: 1, createdAt: -1 })
levelProgressionRequestSchema.index({ student: 1, status: 1, createdAt: -1 })
levelProgressionRequestSchema.index({ student: 1, completedLevel: 1 }, { unique: true })

export const LevelProgressionRequest = mongoose.model(
  'LevelProgressionRequest',
  levelProgressionRequestSchema,
)
