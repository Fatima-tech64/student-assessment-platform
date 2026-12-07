import mongoose from 'mongoose'

const sessionSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userAgent: { type: String, trim: true, maxlength: 400, default: '' },
    ip: { type: String, trim: true, maxlength: 80, default: '' },
    lastSeenAt: { type: Date, required: true },
    idleExpiresAt: { type: Date, required: true, index: true },
    expiresAt: { type: Date, required: true, index: true },
    revokedAt: { type: Date, default: null, index: true },
    revokedReason: { type: String, trim: true, maxlength: 120, default: '' },
  },
  { timestamps: true, versionKey: false },
)

sessionSchema.index({ user: 1, revokedAt: 1, expiresAt: 1 })

export const Session = mongoose.model('Session', sessionSchema)
