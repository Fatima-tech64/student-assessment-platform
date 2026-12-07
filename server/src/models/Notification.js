import mongoose from 'mongoose'

const notificationSchema = new mongoose.Schema(
  {
    institute: { type: mongoose.Schema.Types.ObjectId, ref: 'Institute', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['assignment', 'reminder', 'result', 'system'], default: 'system', index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    body: { type: String, trim: true, maxlength: 1000, default: '' },
    link: { type: String, trim: true, maxlength: 300, default: '' },
    assignment: { type: mongoose.Schema.Types.ObjectId, ref: 'Assignment', default: null, index: true },
    dedupeKey: { type: String, trim: true, maxlength: 160, default: null },
    readAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
)

notificationSchema.index({ user: 1, createdAt: -1 })
notificationSchema.index({ user: 1, dedupeKey: 1 }, { unique: true, sparse: true })

export const Notification = mongoose.model('Notification', notificationSchema)
