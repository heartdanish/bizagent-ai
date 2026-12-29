import { Schema, Types } from 'mongoose';
export type Source = 'demo' | 'imported' | 'manual';
export type Role = 'super_admin' | 'business_owner' | 'business_analyst' | 'viewer';
/** Fields every business collection carries: org isolation + provenance + rollback link. */
export const businessFields = {
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
  source: { type: String, enum: ['demo', 'imported', 'manual'], default: 'manual', index: true },
  datasetId: { type: Schema.Types.ObjectId, ref: 'Dataset', default: null, index: true },
};
export const oid = (v: string | Types.ObjectId): Types.ObjectId => new Types.ObjectId(String(v));
