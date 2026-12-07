import mongoose from 'mongoose'

const authChallengeSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['mfa', 'mfa_setup'], required: true },
    secretEncrypted: { type: String, select: false },
    attempts: { type: Number, default: 0, min: 0 },
    maxAttempts: { type: Number, default: 5, min: 1 },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date, default: null, index: true },
    ip: { type: String, trim: true, maxlength: 80, default: '' },
    userAgent: { type: String, trim: true, maxlength: 400, default: '' },
  },
  { timestamps: true, versionKey: false },
)

authChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const AuthChallenge = mongoose.model('AuthChallenge', authChallengeSchema)
