import { Schema, model } from 'mongoose';
import { businessFields } from './base';
export const Report = model('Report', new Schema({
  ...businessFields, type: { type: String, index: true }, format: String,
  fileName: String, period: Schema.Types.Mixed,
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true }));
export const AuditLog = model('AuditLog', new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  action: { type: String, index: true }, method: String, path: String,
  statusCode: Number, ip: String,
}, { timestamps: true }));
