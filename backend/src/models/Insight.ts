import { Schema, model } from 'mongoose';
import { businessFields } from './base';
// analytics snapshots
export const Analytics = model('Analytics', new Schema({
  ...businessFields, kind: { type: String, index: true }, period: Schema.Types.Mixed,
  metrics: Schema.Types.Mixed, computedAt: { type: Date, default: Date.now },
}, { timestamps: true }));
export const Prediction = model('Prediction', new Schema({
  ...businessFields, kind: { type: String, index: true }, model: String, version: String,
  metrics: Schema.Types.Mixed, result: Schema.Types.Mixed, note: String,
}, { timestamps: true }));
export const AgentRun = model('AgentRun', new Schema({
  ...businessFields, agent: { type: String, index: true }, task: String,
  status: { type: String, default: 'completed', index: true }, durationMs: { type: Number, default: 0 },
  inputSummary: String, outputSummary: String, error: { type: String, default: null },
  question: String,
}, { timestamps: true }));
export const Recommendation = model('Recommendation', new Schema({
  ...businessFields, title: { type: String, required: true }, problem: String,
  evidence: [String], action: String, expectedImpact: String,
  priority: { type: String, enum: ['high', 'medium', 'low'], default: 'medium', index: true },
  confidence: { type: Number, default: 0.7 }, metrics: Schema.Types.Mixed,
  status: { type: String, enum: ['open', 'accepted', 'dismissed', 'done'], default: 'open', index: true },
}, { timestamps: true }));
export const Alert = model('Alert', new Schema({
  ...businessFields, type: { type: String, index: true }, title: String, message: String,
  severity: { type: String, enum: ['high', 'medium', 'low'], default: 'medium' },
  status: { type: String, enum: ['open', 'resolved', 'acknowledged'], default: 'open', index: true },
  metrics: Schema.Types.Mixed,
}, { timestamps: true }));
