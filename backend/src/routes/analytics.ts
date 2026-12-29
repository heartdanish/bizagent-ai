import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { asyncHandler } from '../middleware/error';
import { loadOrgData, overview, salesView, productsView, customersView, financialView } from '../services/analytics';
import { parsePeriod } from '../utils/helpers';
import { badRequest } from '../utils/errors';

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth);
const periodOf = (req: any) => {
  try { return parsePeriod(req.query.from as string, req.query.to as string); }
  catch { throw badRequest('Invalid from/to dates'); }
};
analyticsRouter.get('/overview', asyncHandler(async (req, res) => {
  res.json(await overview(await loadOrgData(req.user!.organizationId), periodOf(req), req.user!.organizationId));
}));
analyticsRouter.get('/sales', asyncHandler(async (req, res) => {
  res.json(salesView(await loadOrgData(req.user!.organizationId), periodOf(req)));
}));
analyticsRouter.get('/products', asyncHandler(async (req, res) => {
  res.json(productsView(await loadOrgData(req.user!.organizationId), periodOf(req)));
}));
analyticsRouter.get('/customers', asyncHandler(async (req, res) => {
  res.json(customersView(await loadOrgData(req.user!.organizationId), periodOf(req)));
}));
analyticsRouter.get('/financial', asyncHandler(async (req, res) => {
  res.json(financialView(await loadOrgData(req.user!.organizationId), periodOf(req)));
}));
