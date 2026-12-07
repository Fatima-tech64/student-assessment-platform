import mongoose from 'mongoose'

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 180,
      index: true,
    },
    passwordHash: { type: String, required: true, select: false },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    role: { type: String, enum: ['admin', 'student'], required: true, index: true },
    status: {
      type: String,
      enum: ['active', 'invited', 'inactive', 'suspended'],
      default: 'active',
      index: true,
    },
    studentId: { type: String, trim: true, maxlength: 40, sparse: true, unique: true },
    title: { type: String, trim: true, maxlength: 120, default: '' },
    course: { type: String, trim: true, maxlength: 80, default: '' },
    batchId: { type: String, trim: true, maxlength: 40, default: '' },
    initials: { type: String, trim: true, maxlength: 4, default: '' },
    mfaEnabled: { type: Boolean, default: false },
    mfaSecret: { type: String, select: false },
    mfaEnrolledAt: { type: Date },
    failedLoginAttempts: { type: Number, default: 0, min: 0 },
    lockedUntil: { type: Date },
    lastLoginAt: { type: Date },
    passwordChangedAt: { type: Date },
  },
  { timestamps: true, versionKey: false },
)

userSchema.methods.toSafeJSON = function toSafeJSON() {
  const initials =
    this.initials ||
    this.name
      .split(' ')
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase()

  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    status: this.status,
    studentId: this.studentId || null,
    title: this.title || '',
    course: this.course || '',
    batchId: this.batchId || '',
    initials,
    mfaEnabled: Boolean(this.mfaEnabled),
    lastLoginAt: this.lastLoginAt || null,
  }
}

export const User = mongoose.model('User', userSchema)
