import mongoose from 'mongoose'

const integrityEventSchema = new mongoose.Schema(
  {
    institute: { type: mongoose.Schema.Types.ObjectId, ref: 'Institute', required: true, index: true },
    attempt: { type: mongoose.Schema.Types.ObjectId, ref: 'Attempt', required: true, index: true },
    assignment: { type: mongoose.Schema.Types.ObjectId, ref: 'Assignment', required: true, index: true },
    test: { type: mongoose.Schema.Types.ObjectId, ref: 'Test', required: true, index: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: [
        'fullscreen_exit',
        'visibility_change',
        'focus_loss',
        'copy',
        'paste',
        'cut',
        'context_menu',
        'keyboard_shortcut',
        'other',
      ],
      required: true,
      index: true,
    },
    group: { type: String, enum: ['fullscreen', 'tab', 'other'], required: true, index: true },
    occurredAt: { type: Date, default: Date.now, index: true },
    clientOccurredAt: { type: Date, default: null },
    policyAction: { type: String, enum: ['logged', 'warn', 'auto_submit', 'flag'], default: 'logged' },
    countsAfter: { type: mongoose.Schema.Types.Mixed, default: {} },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    ip: { type: String, trim: true, maxlength: 80, default: '' },
    userAgent: { type: String, trim: true, maxlength: 500, default: '' },
    requestId: { type: String, trim: true, maxlength: 80, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
)

integrityEventSchema.index({ attempt: 1, occurredAt: -1 })
integrityEventSchema.index({ student: 1, occurredAt: -1 })

export const IntegrityEvent = mongoose.model('IntegrityEvent', integrityEventSchema)
