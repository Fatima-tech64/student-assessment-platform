import mongoose from 'mongoose'

const reportExportSchema = new mongoose.Schema(
  {
    institute: { type: mongoose.Schema.Types.ObjectId, ref: 'Institute', required: true, index: true },
    reference: { type: String, required: true, unique: true, trim: true, maxlength: 40 },
    kind: {
      type: String,
      enum: ['overall', 'test', 'batch', 'student'],
      default: 'overall',
      index: true,
    },
    format: { type: String, enum: ['csv', 'xls', 'pdf'], required: true },
    filters: { type: mongoose.Schema.Types.Mixed, default: {} },
    rowCount: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['completed', 'failed'], default: 'completed' },
    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    downloadCount: { type: Number, default: 0, min: 0 },
    lastDownloadedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
)

reportExportSchema.index({ institute: 1, createdAt: -1 })

export const ReportExport = mongoose.model('ReportExport', reportExportSchema)
