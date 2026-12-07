import mongoose from 'mongoose'

const passwordResetTokenSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null, index: true },
    requestedIp: { type: String, trim: true, maxlength: 80, default: '' },
  },
  { timestamps: true, versionKey: false },
)

passwordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const PasswordResetToken = mongoose.model('PasswordResetToken', passwordResetTokenSchema)
