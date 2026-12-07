import mongoose from 'mongoose'

const testVersionSchema = new mongoose.Schema(
  {
    test: { type: mongoose.Schema.Types.ObjectId, ref: 'Test', required: true, index: true },
    version: { type: Number, required: true, min: 1 },
    snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    reason: { type: String, trim: true, maxlength: 200, default: 'Test published' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, versionKey: false },
)

testVersionSchema.index({ test: 1, version: 1 }, { unique: true })

export const TestVersion = mongoose.model('TestVersion', testVersionSchema)
