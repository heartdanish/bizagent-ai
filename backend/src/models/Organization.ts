import { Schema, model } from 'mongoose';
const schema = new Schema({
  name: { type: String, required: true, trim: true },
  industry: { type: String, default: '' },
  currency: { type: String, default: 'INR' },
  isDemo: { type: Boolean, default: false, index: true },
  ai: { provider: { type: String, default: '' }, model: { type: String, default: '' } },
  alertThresholds: {
    revenueDeclinePct: { type: Number, default: 10 },
    lowStockUnits: { type: Number, default: 10 },
    returnRatePct: { type: Number, default: 8 },
    churnRiskPct: { type: Number, default: 25 },
  },
}, { timestamps: true });
export const Organization = model('Organization', schema);
