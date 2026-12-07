import mongoose from 'mongoose'

const adjustmentSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['extra_attempt', 'extension'], required: true },
    attempts: { type: Number, default: 0, min: 0 },
    minutes: { type: Number, default: 0, min: 0 },
    previousEndsAt: { type: Date, default: null },
    newEndsAt: { type: Date, default: null },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { _id: true, timestamps: { createdAt: true, updatedAt: false } },
)

const reminderSchema = new mongoose.Schema(
  {
    sentAt: { type: Date, default: Date.now },
    sentBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    notification: { type: mongoose.Schema.Types.ObjectId, ref: 'Notification', default: null },
  },
  { _id: false },
)

const assignmentSchema = new mongoose.Schema(
  {
    institute: { type: mongoose.Schema.Types.ObjectId, ref: 'Institute', required: true, index: true },
    test: { type: mongoose.Schema.Types.ObjectId, ref: 'Test', required: true, index: true },
    testVersion: { type: mongoose.Schema.Types.ObjectId, ref: 'TestVersion', required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    batch: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', default: null, index: true },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    startsAt: { type: Date, required: true, index: true },
    endsAt: { type: Date, required: true, index: true },
    dueAt: { type: Date, required: true },
    policy: { type: mongoose.Schema.Types.Mixed, required: true },
    attemptsAllowed: { type: Number, default: 1, min: 1, max: 10 },
    extraAttempts: { type: Number, default: 0, min: 0, max: 50 },
    attemptsUsed: { type: Number, default: 0, min: 0 },
    inProgressAttempt: { type: mongoose.Schema.Types.ObjectId, ref: 'Attempt', default: null },
    lastAttemptStatus: { type: String, enum: ['submitted', 'auto_submitted'], default: null },
    lastResult: { type: mongoose.Schema.Types.ObjectId, ref: 'Result', default: null },
    lastResultStatus: {
      type: String,
      enum: ['pending_review', 'evaluated', 'released'],
      default: null,
    },
    adjustments: { type: [adjustmentSchema], default: [] },
    reminders: { type: [reminderSchema], default: [] },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { timestamps: true, versionKey: false },
)

assignmentSchema.index({ test: 1, student: 1 }, { unique: true })
assignmentSchema.index({ student: 1, startsAt: -1 })
assignmentSchema.index({ batch: 1, startsAt: -1 })

export const Assignment = mongoose.model('Assignment', assignmentSchema)
