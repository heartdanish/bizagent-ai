import { OrgData, Period, productRows, customersView, kpisFor } from './analytics';
import { Alert, Organization } from '../models';

export interface Thresholds { revenueDeclinePct: number; lowStockUnits: number; returnRatePct: number; churnRiskPct: number }
export async function evaluateAlerts(organizationId: string, data: OrgData, p: Period) {
  const org = await Organization.findById(organizationId).lean();
  const t: Thresholds = { revenueDeclinePct: 10, lowStockUnits: 10, returnRatePct: 8, churnRiskPct: 25,
    ...(org?.alertThresholds || {}) };
  const kpis = kpisFor(data, p);
  const prevP: Period = { from: new Date(p.from.getTime() - (p.to.getTime() - p.from.getTime()) - 1), to: new Date(p.from.getTime() - 1) };
  const prev = kpisFor(data, prevP);
  const candidates: any[] = [];
  if (prev.netRevenue > 0) {
    const decline = ((prev.netRevenue - kpis.netRevenue) / prev.netRevenue) * 100;
    if (decline >= t.revenueDeclinePct) candidates.push({ type: 'revenue_decline', severity: 'high',
      title: 'Revenue decline', message: `Net revenue fell ${decline.toFixed(1)}% vs previous period (${kpis.netRevenue} vs ${prev.netRevenue}), beyond the ${t.revenueDeclinePct}% threshold.`,
      metrics: { declinePct: Number(decline.toFixed(2)), netRevenue: kpis.netRevenue, previousNetRevenue: prev.netRevenue } });
  }
  const low = productRows(data, p).filter((r) => r.stock <= t.lowStockUnits && r.unitsSold > 0);
  if (low.length) candidates.push({ type: 'low_stock', severity: 'medium', title: 'Low stock on selling products',
    message: `${low.length} selling product(s) at or below ${t.lowStockUnits} units, e.g. ${low.slice(0, 3).map((r) => `${r.name} (${r.stock})`).join(', ')}.`,
    metrics: { count: low.length, skus: low.slice(0, 10).map((r) => r.sku) } });
  if (kpis.returnRate >= t.returnRatePct) candidates.push({ type: 'return_rate', severity: 'medium',
    title: 'High return rate', message: `Return rate ${kpis.returnRate}% exceeds the ${t.returnRatePct}% threshold.`,
    metrics: { returnRate: kpis.returnRate } });
  const cust = customersView(data, p);
  const active = cust.rfm.length;
  const high = cust.churnRisk.filter((c) => c.churnRisk === 'high').length;
  const churnPct = active ? (high / active) * 100 : 0;
  if (churnPct >= t.churnRiskPct) candidates.push({ type: 'churn_risk', severity: 'medium',
    title: 'Elevated churn risk', message: `${high} of ${active} active customers (${churnPct.toFixed(1)}%) are high churn-risk (heuristic), beyond the ${t.churnRiskPct}% threshold.`,
    metrics: { highChurn: high, activeCustomers: active, churnPct: Number(churnPct.toFixed(2)) } });
  let created = 0;
  for (const c of candidates) {
    const exists = await Alert.findOne({ organizationId, type: c.type, status: 'open' }).lean();
    if (!exists) { await Alert.create({ ...c, organizationId, source: 'manual', status: 'open' }); created++; }
  }
  const alerts = await Alert.find({ organizationId }).sort({ createdAt: -1 }).limit(50).lean();
  return { created, thresholds: t, alerts: alerts.map(serializeAlert) };
}
export const serializeAlert = (a: any) => ({ id: String(a._id), type: a.type, title: a.title, message: a.message,
  severity: a.severity, status: a.status, metrics: a.metrics, createdAt: a.createdAt });
