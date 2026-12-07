import mongoose from 'mongoose'

const poolSchema = new mongoose.Schema(
  {
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', default: null },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
    topic: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic', default: null },
    level: { type: mongoose.Schema.Types.ObjectId, ref: 'Level', default: null },
    type: {
      type: String,
      enum: ['single_choice', 'multiple_select', 'true_false', 'short_answer', null],
      default: null,
    },
    count: { type: Number, required: true, min: 1, max: 200 },
  },
  { _id: false },
)

const rulesSchema = new mongoose.Schema(
  {
    durationMinutes: { type: Number, default: 30, min: 1, max: 300 },
    passPercent: { type: Number, default: 40, min: 0, max: 100 },
    negativeMarking: { type: Boolean, default: true },
    shuffleQuestions: { type: Boolean, default: false },
    shuffleOptions: { type: Boolean, default: false },
    navigation: { type: String, enum: ['free', 'sequential'], default: 'free' },
    attemptsAllowed: { type: Number, default: 1, min: 1, max: 10 },
    releaseResults: { type: String, enum: ['immediate', 'after_window', 'manual'], default: 'immediate' },
    showLeaderboard: { type: Boolean, default: false },
    leaderboardRelease: { type: String, enum: ['after_window', 'after_results', 'manual'], default: 'after_window' },
    fullscreenLimit: { type: Number, default: 1, min: 0, max: 50 },
    tabLimit: { type: Number, default: 2, min: 0, max: 50 },
    integrityAction: {
      type: String,
      enum: ['warn', 'auto_submit', 'auto_submit_after_exceed', 'flag'],
      default: 'warn',
    },
    latePolicy: { type: String, enum: ['not_allowed', 'allow_with_penalty'], default: 'not_allowed' },
    penaltyPercent: { type: Number, default: 0, min: 0, max: 100 },
  },
  { _id: false },
)

const selectionSchema = new mongoose.Schema(
  {
    mode: { type: String, enum: ['manual', 'random'], default: 'manual' },
    questionIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'Question', default: [] },
    pools: { type: [poolSchema], default: [] },
  },
  { _id: false },
)

const testSchema = new mongoose.Schema(
  {
    institute: { type: mongoose.Schema.Types.ObjectId, ref: 'Institute', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    instructions: { type: String, trim: true, maxlength: 4000, default: '' },
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null, index: true },
    level: { type: mongoose.Schema.Types.ObjectId, ref: 'Level', default: null, index: true },
    status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft', index: true },
    rules: { type: rulesSchema, default: () => ({}) },
    selection: { type: selectionSchema, default: () => ({}) },
    totalQuestions: { type: Number, default: 0, min: 0 },
    totalMarks: { type: Number, default: 0, min: 0 },
    passMarks: { type: Number, default: 0, min: 0 },
    publishedVersion: { type: mongoose.Schema.Types.ObjectId, ref: 'TestVersion', default: null },
    publishedVersionNumber: { type: Number, default: 0, min: 0 },
    publishedAt: { type: Date, default: null },
    archivedAt: { type: Date, default: null },
    leaderboardPublishedAt: { type: Date, default: null },
    leaderboardPublishedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, versionKey: false },
)

testSchema.index({ institute: 1, status: 1, updatedAt: -1 })
testSchema.index({ title: 'text' })

export const Test = mongoose.model('Test', testSchema)
