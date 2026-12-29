import { Schema, model } from 'mongoose';
const schema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
  type: { type: String, required: true, index: true },
  fileName: { type: String, default: '' },
  rowCount: { type: Number, default: 0 }, importedCount: { type: Number, default: 0 },
  duplicateCount: { type: Number, default: 0 }, errorCount: { type: Number, default: 0 },
  qualityScore: { type: Number, default: 0 },
  source: { type: String, enum: ['demo', 'imported', 'manual'], default: 'imported' },
  status: { type: String, enum: ['active', 'rolled_back'], default: 'active', index: true },
  mapping: { type: Schema.Types.Mixed, default: {} },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
export const Dataset = model('Dataset', schema);
