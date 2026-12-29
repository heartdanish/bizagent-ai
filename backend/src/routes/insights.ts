import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { requireWrite, requireOwnerOrAdmin } from '../middleware/rbac';
import { validateBody } from '../middleware/validate';
import { asyncHandler } from '../middleware/error';
import { notFound } from '../utils/errors';
import { loadOrgData } from '../services/analytics';
import { generateAndStoreRecommendations, serializeRecommendation } from '../services/recommendations';
import { evaluateAlerts, serializeAlert } from '../services/alerts';
import { generateReportFile, REPORT_TYPES, ReportType, ReportFormat } from '../services/reports';
import { Recommendation, Alert, Report, Organization } from '../models';
import { parsePeriod } from '../utils/helpers';

export const recommendationsRouter = Router();
recommendationsRouter.use(requireAuth);
recommendationsRouter.get('/', asyncHandler(async (req, res) => {
  const rows = await Recommendation.find({ organizationId: req.user!.organizationId }).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ recommendations: rows.map(serializeRecommendation) });
}));
recommendationsRouter.post('/generate', requireWrite, asyncHandler(async (req, res) => {
  const data = await loadOrgData(req.user!.organizationId);
  res.json(await generateAndStoreRecommendations(req.user!.organizationId, data, parsePeriod()));
}));
recommendationsRouter.patch('/:id', requireWrite,
  validateBody(z.object({ status: z.enum(['open', 'accepted', 'dismissed', 'done']) })),
  asyncHandler(async (req, res) => {
    const row = await Recommendation.findOneAndUpdate(
      { _id: req.params.id, organizationId: req.user!.organizationId },
      { status: req.body.status }, { new: true }).lean();
    if (!row) throw notFound('Recommendation not found');
    res.json(serializeRecommendation(row));
  }));

export const alertsRouter = Router();
alertsRouter.use(requireAuth);
alertsRouter.get('/', asyncHandler(async (req, res) => {
  const rows = await Alert.find({ organizationId: req.user!.organizationId }).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ alerts: rows.map(serializeAlert) });
}));
alertsRouter.post('/evaluate', requireWrite, asyncHandler(async (req, res) => {
  const data = await loadOrgData(req.user!.organizationId);
  res.json(await evaluateAlerts(req.user!.organizationId, data, parsePeriod()));
}));
alertsRouter.patch('/:id', requireWrite,
  validateBody(z.object({ status: z.enum(['open', 'resolved', 'acknowledged']) })),
  asyncHandler(async (req, res) => {
    const row = await Alert.findOneAndUpdate({ _id: req.params.id, organizationId: req.user!.organizationId },
      { status: req.body.status }, { new: true }).lean();
    if (!row) throw notFound('Alert not found');
    res.json(serializeAlert(row));
  }));
alertsRouter.get('/thresholds', asyncHandler(async (req, res) => {
  const org = await Organization.findById(req.user!.organizationId).lean();
  res.json({ thresholds: org?.alertThresholds || { revenueDeclinePct: 10, lowStockUnits: 10, returnRatePct: 8, churnRiskPct: 25 } });
}));
alertsRouter.put('/thresholds', requireOwnerOrAdmin, validateBody(z.object({
  revenueDeclinePct: z.number().min(0).max(100), lowStockUnits: z.number().int().min(0),
  returnRatePct: z.number().min(0).max(100), churnRiskPct: z.number().min(0).max(100) })),
  asyncHandler(async (req, res) => {
    const org = await Organization.findByIdAndUpdate(req.user!.organizationId,
      { alertThresholds: req.body }, { new: true }).lean();
    res.json({ thresholds: org?.alertThresholds });
  }));

export const reportsRouter = Router();
reportsRouter.use(requireAuth);
reportsRouter.get('/', asyncHandler(async (req, res) => {
  const rows = await Report.find({ organizationId: req.user!.organizationId }).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ reports: rows.map((r: any) => ({ id: String(r._id), type: r.type, format: r.format,
    fileName: r.fileName, period: r.period, createdAt: r.createdAt })) });
}));
reportsRouter.post('/', requireWrite, validateBody(z.object({
  type: z.enum(REPORT_TYPES), format: z.enum(['pdf', 'csv', 'xlsx']),
  from: z.string().optional(), to: z.string().optional() })),
  asyncHandler(async (req, res) => {
    const orgId = req.user!.organizationId;
    const period = parsePeriod(req.body.from, req.body.to);
    const data = await loadOrgData(orgId);
    const file = await generateReportFile(req.body.type as ReportType, req.body.format as ReportFormat, data, period, orgId);
    await Report.create({ organizationId: orgId, source: 'manual', type: req.body.type,
      format: req.body.format, fileName: file.fileName,
      period: { from: period.from, to: period.to }, createdBy: req.user!.id });
    res.setHeader('content-type', file.contentType);
    res.setHeader('content-disposition', `attachment; filename="${file.fileName}"`);
    res.send(file.buffer);
  }));
