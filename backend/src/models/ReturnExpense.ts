import { Schema, model } from 'mongoose';
import { businessFields } from './base';
const returnSchema = new Schema({
  ...businessFields,
  orderId: { type: Schema.Types.ObjectId, ref: 'Order', index: true },
  orderNumber: { type: String, default: '' },
  productId: { type: Schema.Types.ObjectId, ref: 'Product', index: true }, sku: { type: String, default: '' },
  quantity: { type: Number, default: 1, min: 0 }, unitCost: { type: Number, default: 0, min: 0 },
  amount: { type: Number, required: true, min: 0 },
  reason: { type: String, default: 'Other' },
  status: { type: String, enum: ['completed', 'pending', 'rejected'], default: 'completed', index: true },
  returnedAt: { type: Date, required: true, index: true },
}, { timestamps: true });
export const Return = model('Return', returnSchema);

const expenseSchema = new Schema({
  ...businessFields,
  category: { type: String, required: true, index: true }, amount: { type: Number, required: true, min: 0 },
  description: { type: String, default: '' }, incurredAt: { type: Date, required: true, index: true },
}, { timestamps: true });
export const Expense = model('Expense', expenseSchema);
