import mongoose from 'mongoose'

const answerSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true, trim: true, maxlength: 40 },
    selected: { type: [Number], default: [] },
    text: { type: String, trim: true, maxlength: 5000, default: '' },
    updatedAt: { type: Date, default: Date.now },
    timeSpentSeconds: { type: Number, default: 0, min: 0 },
    firstInteractionAt: { type: Date, default: null },
    lastInteractionAt: { type: Date, default: null },
    answerChanges: { type: Number, default: 0, min: 0 },
    views: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
)

const questionOrderSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true, trim: true, maxlength: 40 },
    optionOrder: { type: [Number], default: [] },
  },
  { _id: false },
)

const integrityCountsSchema = new mongoose.Schema(
  {
    fullscreen: { type: Number, default: 0, min: 0 },
    tab: { type: Number, default: 0, min: 0 },
    other: { type: Number, default: 0, min: 0 },
    total: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
)

const integritySchema = new mongoose.Schema(
  {
    counts: { type: integrityCountsSchema, default: () => ({}) },
    status: { type: String, enum: ['clean', 'warned', 'flagged', 'cleared', 'confirmed'], default: 'clean' },
    reviewRequired: { type: Boolean, default: false, index: true },
    reviewStatus: { type: String, enum: ['none', 'pending', 'cleared', 'confirmed'], default: 'none' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewReason: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { _id: false },
)

const attemptSchema = new mongoose.Schema(
  {
    institute: { type: mongoose.Schema.Types.ObjectId, ref: 'Institute', required: true, index: true },
    assignment: { type: mongoose.Schema.Types.ObjectId, ref: 'Assignment', required: true, index: true },
    test: { type: mongoose.Schema.Types.ObjectId, ref: 'Test', required: true, index: true },
    testVersion: { type: mongoose.Schema.Types.ObjectId, ref: 'TestVersion', required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    attemptNumber: { type: Number, required: true, min: 1 },
    status: {
      type: String,
      enum: ['in_progress', 'submitted', 'auto_submitted'],
      default: 'in_progress',
      index: true,
    },
    policy: { type: mongoose.Schema.Types.Mixed, required: true },
    seed: { type: String, required: true },
    questionOrder: { type: [questionOrderSchema], default: [] },
    answers: { type: [answerSchema], default: [] },
    flagged: { type: [String], default: [] },
    startedAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true, index: true },
    submittedAt: { type: Date, default: null },
    submitReason: { type: String, trim: true, maxlength: 120, default: '' },
    durationSeconds: { type: Number, required: true, min: 1 },
    lastSavedAt: { type: Date, default: null },
    lastSaveKey: { type: String, trim: true, maxlength: 120, default: '' },
    answeredCount: { type: Number, default: 0, min: 0 },
    analytics: { type: mongoose.Schema.Types.Mixed, default: {} },
    integrity: { type: integritySchema, default: () => ({}) },
  },
  { timestamps: true, versionKey: false },
)

attemptSchema.index(
  { assignment: 1, student: 1 },
  { unique: true, partialFilterExpression: { status: 'in_progress' } },
)
attemptSchema.index({ assignment: 1, attemptNumber: 1 }, { unique: true })
attemptSchema.index({ student: 1, createdAt: -1 })

export const Attempt = mongoose.model('Attempt', attemptSchema)
