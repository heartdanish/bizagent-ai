import { Schema, model } from 'mongoose';
import { businessFields } from './base';
const schema = new Schema({
  ...businessFields,
  productId: { type: Schema.Types.ObjectId, ref: 'Product', index: true },
  sku: { type: String, required: true }, stock: { type: Number, default: 0, min: 0 },
  reorderLevel: { type: Number, default: 10 }, warehouse: { type: String, default: 'Main' },
}, { timestamps: true });
schema.index({ organizationId: 1, sku: 1 }, { unique: true });
export const Inventory = model('Inventory', schema);
