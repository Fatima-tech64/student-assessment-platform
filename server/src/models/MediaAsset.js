import mongoose from 'mongoose'

const mediaAssetSchema = new mongoose.Schema(
  {
    question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true, index: true },
    filename: { type: String, required: true, maxlength: 200 },
    originalName: { type: String, required: true, maxlength: 260 },
    mime: { type: String, required: true, maxlength: 80 },
    size: { type: Number, required: true, min: 1 },
    storageKey: { type: String, required: true, unique: true, maxlength: 300 },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, versionKey: false },
)

export const MediaAsset = mongoose.model('MediaAsset', mediaAssetSchema)
