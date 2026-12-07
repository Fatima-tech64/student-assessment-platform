import mongoose from 'mongoose'

const batchSchema = new mongoose.Schema(
  {
    institute: { type: mongoose.Schema.Types.ObjectId, ref: 'Institute', required: true, index: true },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 24 },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    mentor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    academicYear: { type: String, trim: true, maxlength: 20, default: '' },
    capacity: { type: Number, default: 40, min: 1, max: 1000 },
    schedule: { type: String, trim: true, maxlength: 120, default: '' },
    status: { type: String, enum: ['active', 'archived'], default: 'active', index: true },
  },
  { timestamps: true, versionKey: false },
)

batchSchema.index({ institute: 1, code: 1 }, { unique: true })

export const Batch = mongoose.model('Batch', batchSchema)
