import mongoose from 'mongoose'

const levelSchema = new mongoose.Schema(
  {
    institute: { type: mongoose.Schema.Types.ObjectId, ref: 'Institute', required: true, index: true },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 24 },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    order: { type: Number, default: 0, min: 0 },
    progressionOrder: { type: Number, default: undefined, min: 1 },
    status: { type: String, enum: ['active', 'archived'], default: 'active', index: true },
  },
  { timestamps: true, versionKey: false },
)

levelSchema.index({ institute: 1, code: 1 }, { unique: true })
levelSchema.index(
  { institute: 1, progressionOrder: 1 },
  { unique: true, partialFilterExpression: { progressionOrder: { $gt: 0 } } },
)

export const Level = mongoose.model('Level', levelSchema)
