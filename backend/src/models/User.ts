import { Schema, model } from 'mongoose';
const schema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true, unique: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['super_admin', 'business_owner', 'business_analyst', 'viewer'], default: 'viewer', index: true },
  resetTokenHash: { type: String, default: null, select: false },
  resetTokenExpires: { type: Date, default: null },
  inviteTokenHash: { type: String, default: null, select: false },
}, { timestamps: true });
export const User = model('User', schema);
