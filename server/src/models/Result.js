import mongoose from 'mongoose'

const resultAnswerSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true, trim: true, maxlength: 40 },
    questionVersion: { type: Number, default: 1 },
    type: {
      type: String,
      enum: ['single_choice', 'multiple_select', 'true_false', 'short_answer'],
      required: true,
    },
    text: { type: String, trim: true, maxlength: 5000, default: '' },
    options: { type: [String], default: [] },
    selected: { type: [Number], default: [] },
    correct: { type: [Number], default: [] },
    correctAnswerText: { type: String, trim: true, maxlength: 2000, default: '' },
    explanation: { type: String, trim: true, maxlength: 5000, default: '' },
    topic: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic', default: null },
    tags: { type: [String], default: [] },
    marks: { type: Number, required: true, min: 0 },
    negativeMarks: { type: Number, default: 0, min: 0 },
    marksAwarded: { type: Number, default: 0 },
    answered: { type: Boolean, default: false },
    correctAnswer: { type: Boolean, default: false },
    reviewRequired: { type: Boolean, default: false },
    reviewStatus: {
      type: String,
      enum: ['not_required', 'pending', 'reviewed'],
      default: 'not_required',
    },
    reviewerMarks: { type: Number, default: null },
    feedback: { type: String, trim: true, maxlength: 1000, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    timeSpentSeconds: { type: Number, default: 0, min: 0 },
    firstInteractionAt: { type: Date, default: null },
    lastInteractionAt: { type: Date, default: null },
    answerChanges: { type: Number, default: 0, min: 0 },
    views: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
)

const resultSchema = new mongoose.Schema(
  {
    institute: { type: mongoose.Schema.Types.ObjectId, ref: 'Institute', required: true, index: true },
    attempt: { type: mongoose.Schema.Types.ObjectId, ref: 'Attempt', required: true, unique: true },
    assignment: { type: mongoose.Schema.Types.ObjectId, ref: 'Assignment', required: true, index: true },
    test: { type: mongoose.Schema.Types.ObjectId, ref: 'Test', required: true, index: true },
    testVersion: { type: mongoose.Schema.Types.ObjectId, ref: 'TestVersion', required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    batch: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', default: null, index: true },
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', default: null, index: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null, index: true },
    level: { type: mongoose.Schema.Types.ObjectId, ref: 'Level', default: null, index: true },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    attemptNumber: { type: Number, required: true, min: 1 },
    status: {
      type: String,
      enum: ['pending_review', 'evaluated', 'released'],
      default: 'pending_review',
      index: true,
    },
    releasePolicy: {
      type: String,
      enum: ['immediate', 'after_window', 'manual'],
      default: 'manual',
      index: true,
    },
    releaseDueAt: { type: Date, default: null },
    marks: { type: Number, default: 0 },
    totalMarks: { type: Number, default: 0, min: 0 },
    percentage: { type: Number, default: 0, min: 0, max: 100 },
    passMarks: { type: Number, default: 0, min: 0 },
    passed: { type: Boolean, default: false },
    negativeDeduction: { type: Number, default: 0, min: 0 },
    correctCount: { type: Number, default: 0, min: 0 },
    wrongCount: { type: Number, default: 0, min: 0 },
    unansweredCount: { type: Number, default: 0, min: 0 },
    totalQuestions: { type: Number, default: 0, min: 0 },
    answeredCount: { type: Number, default: 0, min: 0 },
    requiresManualReview: { type: Boolean, default: false, index: true },
    manualReviewPending: { type: Number, default: 0, min: 0 },
    breakdown: { type: [resultAnswerSchema], default: [] },
    feedback: { type: String, trim: true, maxlength: 2000, default: '' },
    analytics: { type: mongoose.Schema.Types.Mixed, default: {} },
    submittedAt: { type: Date, required: true, index: true },
    evaluatedAt: { type: Date, default: null },
    releasedAt: { type: Date, default: null, index: true },
    releasedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    releaseMode: { type: String, enum: ['auto', 'manual', null], default: null },
    releaseReason: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { timestamps: true, versionKey: false },
)

resultSchema.index({ institute: 1, submittedAt: -1 })
resultSchema.index({ test: 1, status: 1 })
resultSchema.index({ student: 1, status: 1, submittedAt: -1 })
resultSchema.index({ batch: 1, status: 1 })
resultSchema.index({ status: 1, releasePolicy: 1 })

export const Result = mongoose.model('Result', resultSchema)
