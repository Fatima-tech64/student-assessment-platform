import mongoose from 'mongoose'

const instituteSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      match: /^[A-Z0-9-]{2,24}$/,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    legalName: { type: String, trim: true, maxlength: 180, default: '' },
    tagline: { type: String, trim: true, maxlength: 180, default: '' },
    email: { type: String, trim: true, lowercase: true, maxlength: 180, default: '' },
    phone: { type: String, trim: true, maxlength: 40, default: '' },
    address: { type: String, trim: true, maxlength: 240, default: '' },
    academicYear: { type: String, trim: true, maxlength: 20, default: '' },
    timezone: { type: String, trim: true, maxlength: 60, default: 'Asia/Kolkata' },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, result) {
        result.id = result._id.toString()
        delete result._id
        return result
      },
    },
  },
)

export const Institute = mongoose.model('Institute', instituteSchema)
