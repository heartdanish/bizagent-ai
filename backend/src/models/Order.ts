import { Schema, model } from 'mongoose';
import { businessFields } from './base';
const orderSchema = new Schema({
  ...businessFields,
  orderNumber: { type: String, required: true },
  customerId: { type: Schema.Types.ObjectId, ref: 'Customer', index: true },
  customerName: { type: String, default: '' },
  channel: { type: String, default: 'Online', index: true }, city: { type: String, default: '' },
  status: { type: String, enum: ['completed', 'pending', 'cancelled'], default: 'completed', index: true },
  discount: { type: Number, default: 0, min: 0 }, grossTotal: { type: Number, default: 0 },
  total: { type: Number, default: 0 },
  orderedAt: { type: Date, required: true, index: true },
}, { timestamps: true });
orderSchema.index({ organizationId: 1, orderNumber: 1 }, { unique: true });
export const Order = model('Order', orderSchema);

const itemSchema = new Schema({
  ...businessFields,
  orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
  productId: { type: Schema.Types.ObjectId, ref: 'Product', index: true },
  sku: { type: String, default: '' }, productName: { type: String, default: '' },
  category: { type: String, default: 'General' },
  quantity: { type: Number, required: true, min: 0 },
  unitPrice: { type: Number, required: true, min: 0 }, unitCost: { type: Number, required: true, min: 0 },
  lineTotal: { type: Number, required: true, min: 0 },
  orderedAt: { type: Date, index: true },
}, { timestamps: true });
export const OrderItem = model('OrderItem', itemSchema);
