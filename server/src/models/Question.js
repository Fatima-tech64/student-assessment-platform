import mongoose from 'mongoose'

const questionSchema = new mongoose.Schema(
  {
    institute: { type: mongoose.Schema.Types.ObjectId, ref: 'Institute', required: true, index: true },
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
    topic: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic', required: true, index: true },
    level: { type: mongoose.Schema.Types.ObjectId, ref: 'Level', required: true, index: true },
    type: {
      type: String,
      enum: ['single_choice', 'multiple_select', 'true_false', 'short_answer'],
      required: true,
      index: true,
    },
    text: { type: String, required: true, trim: true, maxlength: 5000 },
    options: { type: [String], default: [] },
    correct: { type: [Number], default: [] },
    answerText: { type: String, trim: true, maxlength: 1000, default: '' },
    marks: { type: Number, required: true, min: 0.5, max: 100 },
    negativeMarks: { type: Number, default: 0, min: 0, max: 100 },
    explanation: { type: String, trim: true, maxlength: 3000, default: '' },
    tags: { type: [String], default: [] },
    status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft', index: true },
    version: { type: Number, default: 1, min: 1 },
    usageCount: { type: Number, default: 0, min: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
)

questionSchema.index({ course: 1, subject: 1, topic: 1, level: 1, status: 1 })
questionSchema.index({ text: 'text', tags: 'text' })

export const Question = mongoose.model('Question', questionSchema)
