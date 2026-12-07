import mongoose from 'mongoose'

const questionVersionSchema = new mongoose.Schema(
  {
    question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true, index: true },
    version: { type: Number, required: true, min: 1 },
    snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    reason: { type: String, trim: true, maxlength: 200, default: 'Question updated' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, versionKey: false },
)

questionVersionSchema.index({ question: 1, version: 1 }, { unique: true })

export const QuestionVersion = mongoose.model('QuestionVersion', questionVersionSchema)
