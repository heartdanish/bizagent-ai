import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { asyncHandler } from '../middleware/error';
import { loadOrgData, buildSnapshot, salesView, customersView, productRows } from '../services/analytics';
import { callAiService, AGENTS } from '../services/aiClient';
import { AgentRun, Prediction } from '../models';
import { parsePeriod } from '../utils/helpers';

export const assistantRouter = Router();
assistantRouter.use(requireAuth);
assistantRouter.post('/query', validateBody(z.object({ question: z.string().min(3).max(2000) })),
  asyncHandler(async (req, res) => {
    const orgId = req.user!.organizationId;
    const period = parsePeriod();
    const data = await loadOrgData(orgId);
    const snapshot = await buildSnapshot(data, period, orgId);
    const started = Date.now();
    let result: any;
    try {
      result = await callAiService('/agents/orchestrate', { question: req.body.question, snapshot });
    } catch (e) {
      await AgentRun.create({ organizationId: orgId, source: 'manual', agent: 'Orchestrator',
        task: 'assistant query', status: 'failed', durationMs: Date.now() - started,
        inputSummary: req.body.question.slice(0, 200), outputSummary: '', error: 'AI_SERVICE_UNAVAILABLE',
        question: req.body.question }).catch(() => undefined);
      throw e; // 503, never a fabricated answer
    }
    const runs = Array.isArray(result.runs) && result.runs.length ? result.runs
      : [{ agent: 'Orchestrator', task: 'assistant query', status: 'completed',
          durationMs: Date.now() - started, inputSummary: req.body.question.slice(0, 200),
          outputSummary: String(result.answer || '').slice(0, 300), error: null }];
    const saved = await AgentRun.insertMany(runs.map((r: any) => ({ organizationId: orgId, source: 'manual',
      agent: r.agent, task: r.task, status: r.status || 'completed', durationMs: r.durationMs || 0,
      inputSummary: r.inputSummary || '', outputSummary: r.outputSummary || '', error: r.error || null,
      question: req.body.question })));
    res.json({ answer: result.answer, facts: result.facts || [], predictions: result.predictions || [],
      recommendations: result.recommendations || [], agentsUsed: result.agentsUsed || runs.map((r: any) => r.agent),
      evidence: result.evidence || {}, charts: result.charts || [], period: result.period || snapshot.period,
      assumptions: result.assumptions || [], runId: String(saved[0]._id) });
  }));

export const agentsRouter = Router();
agentsRouter.use(requireAuth);
agentsRouter.get('/', (_req, res) => res.json({ agents: AGENTS }));
agentsRouter.get('/runs', asyncHandler(async (req, res) => {
  const runs = await AgentRun.find({ organizationId: req.user!.organizationId }).sort({ createdAt: -1 }).limit(100).lean();
  res.json({ runs: runs.map((r: any) => ({ id: String(r._id), agent: r.agent, task: r.task, status: r.status,
    durationMs: r.durationMs, inputSummary: r.inputSummary, outputSummary: r.outputSummary,
    error: r.error, createdAt: r.createdAt })) });
}));

export const predictionsRouter = Router();
predictionsRouter.use(requireAuth);
async function persist(orgId: string, kind: string, result: any) {
  await Prediction.create({ organizationId: orgId, source: 'manual', kind,
    model: result.model || kind, version: result.version || '', metrics: result.metrics || {},
    result, note: result.note || '' });
  return result;
}
predictionsRouter.post('/forecast', validateBody(z.object({ horizonDays: z.number().int().min(1).max(365).default(30) })),
  asyncHandler(async (req, res) => {
    const orgId = req.user!.organizationId;
    const data = await loadOrgData(orgId);
    const daily = salesView(data, parsePeriod()).daily.map((d) => ({ date: d.date, revenue: d.revenue }));
    const result = await callAiService('/ml/forecast', { daily, horizonDays: req.body.horizonDays });
    res.json(await persist(orgId, 'forecast', result));
  }));
predictionsRouter.post('/churn', asyncHandler(async (req, res) => {
  const orgId = req.user!.organizationId;
  const data = await loadOrgData(orgId);
  const cust = customersView(data, parsePeriod());
  const customers = cust.rfm.map((r) => ({ customerId: r.customerId, name: r.name,
    recencyDays: r.recencyDays, frequency: r.frequency, monetary: r.monetary }));
  const result = await callAiService('/ml/churn', { customers });
  res.json(await persist(orgId, 'churn', result));
}));
predictionsRouter.post('/anomalies', asyncHandler(async (req, res) => {
  const orgId = req.user!.organizationId;
  const data = await loadOrgData(orgId);
  const daily = salesView(data, parsePeriod()).daily.map((d) => ({ date: d.date, revenue: d.revenue }));
  const result = await callAiService('/ml/anomalies', { daily });
  res.json(await persist(orgId, 'anomalies', result));
}));
predictionsRouter.get('/', asyncHandler(async (req, res) => {
  const rows = await Prediction.find({ organizationId: req.user!.organizationId }).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ predictions: rows.map((r: any) => ({ id: String(r._id), kind: r.kind, model: r.model,
    version: r.version, metrics: r.metrics, note: r.note, createdAt: r.createdAt })) });
}));
// demand helper kept internal for future endpoint parity with ai-service /ml/demand
export async function demandInput(organizationId: string) {
  const data = await loadOrgData(organizationId);
  return productRows(data, parsePeriod()).map((r) => ({ sku: r.sku, unitsSold: r.unitsSold, stock: r.stock, trendPct: 0 }));
}
