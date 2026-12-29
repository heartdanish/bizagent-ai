import { Schema, model } from 'mongoose';
import { businessFields } from './base';
const schema = new Schema({
  ...businessFields,
  sku: { type: String, required: true, trim: true },
  name: { type: String, required: true }, category: { type: String, default: 'General', index: true },
  price: { type: Number, required: true, min: 0 }, cost: { type: Number, required: true, min: 0 },
  stock: { type: Number, default: 0, min: 0 },
}, { timestamps: true });
schema.index({ organizationId: 1, sku: 1 }, { unique: true });
export const Product = model('Product', schema);
