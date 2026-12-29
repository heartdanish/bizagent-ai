import { Schema, model } from 'mongoose';
import { businessFields } from './base';
const schema = new Schema({
  ...businessFields,
  name: { type: String, required: true },
  email: { type: String, lowercase: true, trim: true, default: '' },
  phone: { type: String, default: '' }, city: { type: String, default: '', index: true },
  segment: { type: String, default: 'Regular', index: true },
}, { timestamps: true });
schema.index({ organizationId: 1, email: 1 });
export const Customer = model('Customer', schema);
