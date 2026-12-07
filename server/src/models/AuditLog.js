import mongoose from 'mongoose'

const auditLogSchema = new mongoose.Schema(
  {
    institute: { type: mongoose.Schema.Types.ObjectId, ref: 'Institute', required: true, index: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    action: { type: String, required: true, trim: true, maxlength: 80, index: true },
    entityType: { type: String, required: true, trim: true, maxlength: 40, index: true },
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    reason: { type: String, trim: true, maxlength: 500, default: '' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    requestId: { type: String, trim: true, maxlength: 80, default: '' },
  },
  { timestamps: true, versionKey: false },
)

auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 })
auditLogSchema.index({ createdAt: -1 })

export const AuditLog = mongoose.model('AuditLog', auditLogSchema)
