import mongoose from 'mongoose'

const studentProfileSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    phone: { type: String, trim: true, maxlength: 40, default: '' },
    guardianName: { type: String, trim: true, maxlength: 120, default: '' },
    guardianPhone: { type: String, trim: true, maxlength: 40, default: '' },
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', default: null, index: true },
    batch: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', default: null, index: true },
    authorizedLevel: { type: mongoose.Schema.Types.ObjectId, ref: 'Level', default: null, index: true },
    completedLevels: {
      type: [
        new mongoose.Schema(
          {
            level: { type: mongoose.Schema.Types.ObjectId, ref: 'Level', required: true },
            assessment: { type: mongoose.Schema.Types.ObjectId, ref: 'Test', default: null },
            result: { type: mongoose.Schema.Types.ObjectId, ref: 'Result', default: null },
            score: { type: Number, default: 0 },
            totalMarks: { type: Number, default: 0 },
            completedAt: { type: Date, default: Date.now },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    progressionUpdatedAt: { type: Date, default: null },
    joinedAt: { type: Date, default: Date.now },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { timestamps: true, versionKey: false },
)

studentProfileSchema.index({ course: 1, batch: 1 })

export const StudentProfile = mongoose.model('StudentProfile', studentProfileSchema)
