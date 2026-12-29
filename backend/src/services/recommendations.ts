import { OrgData, Period, productRows, customersView, kpisFor } from './analytics';
import { Recommendation } from '../models';
import { round2 } from '../utils/helpers';

/** Recommendations from real analytics only. Evidence strings carry actual numbers;
 *  expectedImpact is qualitative or computed from actual figures with the method stated — no fabricated savings. */
export function buildRecommendations(data: OrgData, p: Period) {
  const rows = productRows(data, p);
  const prevP: Period = { from: new Date(p.from.getTime() - (p.to.getTime() - p.from.getTime()) - 1), to: new Date(p.from.getTime() - 1) };
  const prevRows = new Map(productRows(data, prevP).map((r) => [r.sku, r]));
  const kpis = kpisFor(data, p); const prevKpis = kpisFor(data, prevP);
  const cust = customersView(data, p);
  const recs: any[] = [];
  for (const r of rows) {
    const prev = prevRows.get(r.sku);
    if (prev && prev.revenue > 0 && r.revenue < prev.revenue * 0.7 && r.stock >= 80) {
      recs.push({ title: `Clear declining, overstocked product: ${r.name}`, priority: 'high', confidence: 0.82,
        problem: 'Sales are falling while stock remains high, tying up working capital.',
        evidence: [`Revenue fell from ${prev.revenue} to ${r.revenue} vs previous period.`, `Current stock is ${r.stock} units at cost ${r.cost} each (stock value ${round2(r.stock * r.cost)}).`],
        action: 'Run a targeted promotion or bundle, and pause reordering until stock normalises.',
        expectedImpact: `Qualitative: converting part of the ${round2(r.stock * r.cost)} stock value (stock × unit cost) back to cash; actual recovery depends on discount depth.`,
        metrics: { sku: r.sku, revenue: r.revenue, previousRevenue: prev.revenue, stock: r.stock } });
    }
    if (r.stock <= 10 && r.unitsSold >= 20) {
      recs.push({ title: `Reorder low-stock best seller: ${r.name}`, priority: 'high', confidence: 0.88,
        problem: 'A proven seller is about to stock out.',
        evidence: [`Sold ${r.unitsSold} units for ${r.revenue} revenue in period.`, `Only ${r.stock} units remain.`],
        action: 'Place a reorder now and consider a safety-stock level based on recent daily sales.',
        expectedImpact: 'Qualitative: avoids lost sales on a demonstrated seller; no savings figure is claimed.',
        metrics: { sku: r.sku, unitsSold: r.unitsSold, stock: r.stock, revenue: r.revenue } });
    }
    if (r.returnRate >= 12 && r.unitsSold >= 10) {
      recs.push({ title: `Investigate high returns: ${r.name}`, priority: 'medium', confidence: 0.76,
        problem: 'Return rate is well above a healthy level.',
        evidence: [`Return rate ${r.returnRate}% (${r.returns} returns on ${r.unitsSold} units sold).`],
        action: 'Check product quality, sizing/description accuracy and packaging; review return reasons.',
        expectedImpact: 'Qualitative: fewer refunds and reverse-logistics costs if the root cause is fixed.',
        metrics: { sku: r.sku, returnRate: r.returnRate, returns: r.returns } });
    }
    if (r.profit < 0 && r.unitsSold > 0) {
      recs.push({ title: `Fix negative margin: ${r.name}`, priority: 'high', confidence: 0.9,
        problem: 'This product loses money on every sale at current price/cost.',
        evidence: [`Price ${r.price} vs cost ${r.cost}; period profit ${r.profit} on ${r.unitsSold} units.`],
        action: 'Raise price, renegotiate cost, or delist if neither is possible.',
        expectedImpact: `Computed: at current volume, closing the ${round2(r.cost - r.price)} per-unit gap on ${r.unitsSold} units is worth ${round2(Math.abs(r.profit))} per period (method: |period profit|).`,
        metrics: { sku: r.sku, price: r.price, cost: r.cost, profit: r.profit } });
    }
  }
  const highChurn = cust.churnRisk.filter((c) => c.churnRisk === 'high');
  if (highChurn.length >= 5) {
    recs.push({ title: 'Win back high churn-risk customers', priority: 'medium', confidence: 0.7,
      problem: 'Many previously active customers have gone quiet (heuristic churn risk).',
      evidence: [`${highChurn.length} customers flagged high risk by the recency/frequency heuristic.`,
        `Their combined historical spend is ${round2(highChurn.reduce((s, c) => s + c.monetary, 0))}.`],
      action: 'Send a win-back offer to the top spenders first; run the ML churn prediction for model-based ranking.',
      expectedImpact: 'Qualitative: recovering even a small share of past spenders is cheaper than new acquisition; no figure claimed.',
      metrics: { highChurnCount: highChurn.length } });
  }
  if (prevKpis.netRevenue > 0 && kpis.netRevenue < prevKpis.netRevenue * 0.9) {
    recs.push({ title: 'Revenue is declining vs previous period', priority: 'high', confidence: 0.85,
      problem: 'Net revenue dropped more than 10% period over period.',
      evidence: [`Net revenue ${kpis.netRevenue} vs ${prevKpis.netRevenue} previously.`,
        `Orders ${kpis.totalOrders} vs ${prevKpis.totalOrders}; AOV ${kpis.aov}.`],
      action: 'Diagnose by category/channel, check stock-outs on best sellers, and review pricing/promotions.',
      expectedImpact: 'Qualitative: depends on root cause; no savings figure is claimed.',
      metrics: { netRevenue: kpis.netRevenue, previousNetRevenue: prevKpis.netRevenue } });
  }
  const order = { high: 0, medium: 1, low: 2 } as Record<string, number>;
  return recs.sort((a, b) => order[a.priority] - order[b.priority]).slice(0, 30);
}
export async function generateAndStoreRecommendations(organizationId: string, data: OrgData, p: Period) {
  const recs = buildRecommendations(data, p);
  const created: any[] = [];
  for (const r of recs) {
    const exists = await Recommendation.findOne({ organizationId, title: r.title, status: 'open' }).lean();
    if (!exists) created.push(await Recommendation.create({ ...r, organizationId, source: 'manual', status: 'open' }));
  }
  const all = await Recommendation.find({ organizationId }).sort({ createdAt: -1 }).limit(50).lean();
  return { created: created.length, recommendations: all.map(serializeRecommendation) };
}
export const serializeRecommendation = (r: any) => ({ id: String(r._id), title: r.title, problem: r.problem,
  evidence: r.evidence, action: r.action, expectedImpact: r.expectedImpact, priority: r.priority,
  confidence: r.confidence, metrics: r.metrics, status: r.status, createdAt: r.createdAt });
