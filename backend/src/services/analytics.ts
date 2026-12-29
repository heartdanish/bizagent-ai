import { Product, Customer, Order, OrderItem, Inventory, Return, Expense, Alert } from '../models';
import { computeFinance, FinanceResult } from './finance';
import { round2, pctChange, isoDay, inPeriod } from '../utils/helpers';

export interface OrgData { products: any[]; customers: any[]; orders: any[]; items: any[]; returns: any[]; expenses: any[]; inventory: any[] }
export async function loadOrgData(organizationId: string): Promise<OrgData> {
  const f = { organizationId };
  const [products, customers, orders, items, returns, expenses, inventory] = await Promise.all([
    Product.find(f).lean(), Customer.find(f).lean(), Order.find(f).lean(), OrderItem.find(f).lean(),
    Return.find(f).lean(), Expense.find(f).lean(), Inventory.find(f).lean(),
  ]);
  return { products, customers, orders, items, returns, expenses, inventory };
}
export interface Period { from: Date; to: Date }
const prevPeriod = (p: Period): Period => {
  const len = p.to.getTime() - p.from.getTime();
  return { from: new Date(p.from.getTime() - len - 1), to: new Date(p.from.getTime() - 1) };
};
function slice(data: OrgData, p: Period) {
  const orders = data.orders.filter((o) => inPeriod(o.orderedAt, p.from, p.to));
  const ids = new Set(orders.map((o) => String(o._id)));
  return {
    orders, items: data.items.filter((i) => ids.has(String(i.orderId))),
    returns: data.returns.filter((r) => inPeriod(r.returnedAt, p.from, p.to)),
    expenses: data.expenses.filter((e) => inPeriod(e.incurredAt, p.from, p.to)),
  };
}
export function kpisFor(data: OrgData, p: Period) {
  const s = slice(data, p);
  const fin = computeFinance(s);
  const lowStockCount = data.products.filter((pr) => pr.stock <= 10).length;
  return {
    grossRevenue: fin.grossRevenue, netRevenue: fin.netRevenue, totalOrders: fin.completedOrders,
    totalCustomers: data.customers.length, totalProducts: data.products.length,
    grossProfit: fin.grossProfit, grossMarginPct: fin.grossMarginPct, netProfit: fin.netProfit,
    aov: fin.aov, returnRate: fin.returnRate,
    inventoryUnits: data.inventory.reduce((sum, i) => sum + (i.stock || 0), 0) || data.products.reduce((sum, pr) => sum + pr.stock, 0),
    lowStockCount,
  };
}
function deltas(cur: Record<string, any>, prev: Record<string, any>) {
  const out: Record<string, number | null> = {};
  for (const k of Object.keys(cur)) {
    out[k] = typeof cur[k] === 'number' && typeof prev[k] === 'number' ? pctChange(cur[k], prev[k]) : null;
  }
  return out;
}
export function productRows(data: OrgData, p: Period) {
  const s = slice(data, p);
  const completedIds = new Set(s.orders.filter((o) => o.status === 'completed').map((o) => String(o._id)));
  const bySku = new Map<string, any>();
  for (const pr of data.products) bySku.set(pr.sku, { id: String(pr._id), sku: pr.sku, name: pr.name,
    category: pr.category, price: pr.price, cost: pr.cost, stock: pr.stock, unitsSold: 0, revenue: 0, profit: 0, returns: 0 });
  for (const it of s.items) {
    if (!completedIds.has(String(it.orderId))) continue;
    const row = bySku.get(it.sku) || { id: String(it.productId || it.sku), sku: it.sku, name: it.productName,
      category: it.category, price: it.unitPrice, cost: it.unitCost, stock: 0, unitsSold: 0, revenue: 0, profit: 0, returns: 0 };
    row.unitsSold += it.quantity; row.revenue = round2(row.revenue + it.lineTotal);
    row.profit = round2(row.profit + it.quantity * (it.unitPrice - it.unitCost));
    bySku.set(it.sku, row);
  }
  for (const r of s.returns.filter((x) => x.status === 'completed')) {
    const row = bySku.get(r.sku); if (row) { row.returns += 1; row.revenue = round2(row.revenue - r.amount); }
  }
  return [...bySku.values()].map((r) => ({
    ...r, returnRate: r.unitsSold ? round2((r.returns / Math.max(1, r.unitsSold)) * 100) : 0,
    status: r.profit < 0 ? 'loss-making' : r.stock <= 10 && r.unitsSold > 0 ? 'low-stock'
      : r.unitsSold === 0 ? 'slow-moving' : 'healthy',
  })).sort((a, b) => b.revenue - a.revenue);
}
export function healthScore(kpis: any, deltasPct: any) {
  const factors: { label: string; status: string; detail: string }[] = [];
  let score = 50;
  const margin = kpis.grossMarginPct ?? 0;
  score += margin >= 35 ? 15 : margin >= 20 ? 8 : margin >= 0 ? 0 : -15;
  factors.push({ label: 'Gross margin', status: margin >= 20 ? 'good' : margin >= 0 ? 'watch' : 'poor',
    detail: `Gross margin is ${margin}% of net revenue.` });
  const growth = deltasPct.netRevenue;
  score += growth === null ? 0 : growth >= 10 ? 15 : growth >= 0 ? 7 : growth >= -10 ? -5 : -15;
  factors.push({ label: 'Revenue trend', status: growth === null ? 'watch' : growth >= 0 ? 'good' : 'poor',
    detail: growth === null ? 'No previous-period revenue to compare.' : `Net revenue changed ${growth}% vs previous period.` });
  score += kpis.returnRate <= 4 ? 10 : kpis.returnRate <= 8 ? 3 : -10;
  factors.push({ label: 'Return rate', status: kpis.returnRate <= 4 ? 'good' : kpis.returnRate <= 8 ? 'watch' : 'poor',
    detail: `Return rate is ${kpis.returnRate}% of completed orders.` });
  const lowPct = kpis.totalProducts ? (kpis.lowStockCount / kpis.totalProducts) * 100 : 0;
  score += lowPct <= 10 ? 10 : lowPct <= 25 ? 2 : -10;
  factors.push({ label: 'Stock health', status: lowPct <= 10 ? 'good' : lowPct <= 25 ? 'watch' : 'poor',
    detail: `${kpis.lowStockCount} of ${kpis.totalProducts} products are at or below 10 units.` });
  if (kpis.netProfit === null) {
    factors.push({ label: 'Net profit', status: 'watch', detail: 'No expense records in period, so net profit cannot be computed.' });
  } else {
    score += kpis.netProfit > 0 ? 10 : -10;
    factors.push({ label: 'Net profit', status: kpis.netProfit > 0 ? 'good' : 'poor',
      detail: `Net profit is ${kpis.netProfit} after expenses.` });
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, summary: score >= 75 ? 'Business health looks strong.' : score >= 55 ? 'Business health is stable with areas to watch.'
    : score >= 40 ? 'Business health needs attention.' : 'Business health is at risk.', factors };
}
export async function overview(data: OrgData, p: Period, organizationId: string) {
  const cur = kpisFor(data, p); const prev = kpisFor(data, prevPeriod(p));
  const d = deltas(cur, prev);
  const s = slice(data, p);
  const completed = s.orders.filter((o) => o.status === 'completed');
  const trendMap = new Map<string, { date: string; revenue: number; orders: number }>();
  const orderDay = new Map(completed.map((o) => [String(o._id), isoDay(new Date(o.orderedAt))]));
  for (const o of completed) {
    const day = isoDay(new Date(o.orderedAt));
    const row = trendMap.get(day) || { date: day, revenue: 0, orders: 0 };
    row.orders += 1; row.revenue = round2(row.revenue - (o.discount || 0)); trendMap.set(day, row);
  }
  for (const it of s.items) {
    const day = orderDay.get(String(it.orderId)); if (!day) continue;
    const row = trendMap.get(day)!; row.revenue = round2(row.revenue + it.lineTotal);
  }
  const catMap = new Map<string, { category: string; revenue: number; units: number }>();
  for (const it of s.items) {
    if (!orderDay.has(String(it.orderId))) continue;
    const row = catMap.get(it.category) || { category: it.category, revenue: 0, units: 0 };
    row.revenue = round2(row.revenue + it.lineTotal); row.units += it.quantity; catMap.set(it.category, row);
  }
  const rows = productRows(data, p);
  const alerts = await Alert.find({ organizationId, status: 'open' }).sort({ createdAt: -1 }).limit(10).lean();
  const all = [...data.products, ...data.customers, ...data.orders];
  const demoRecords = all.filter((r) => r.source === 'demo').length;
  const importedRecords = all.filter((r) => r.source === 'imported').length;
  return {
    period: { from: p.from.toISOString(), to: p.to.toISOString() }, kpis: cur, previous: prev, deltasPct: d,
    revenueTrend: [...trendMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
    salesByCategory: [...catMap.values()].sort((a, b) => b.revenue - a.revenue),
    topProducts: rows.slice(0, 10), lowProducts: [...rows].sort((a, b) => a.revenue - b.revenue).slice(0, 10),
    recentOrders: [...data.orders].sort((a, b) => +new Date(b.orderedAt) - +new Date(a.orderedAt)).slice(0, 10)
      .map((o) => ({ id: String(o._id), orderNumber: o.orderNumber, customerName: o.customerName, channel: o.channel,
        city: o.city, status: o.status, total: o.total, orderedAt: o.orderedAt, source: o.source })),
    alerts: alerts.map((a: any) => ({ id: String(a._id), type: a.type, title: a.title, message: a.message,
      severity: a.severity, status: a.status, createdAt: a.createdAt })),
    health: healthScore(cur, d),
    dataSource: { demoRecords, importedRecords,
      label: demoRecords && importedRecords ? 'Demo + imported data' : demoRecords ? 'Demo data (labelled)' : importedRecords ? 'Imported data' : 'Manual / no data' },
  };
}
function bucketTrend(data: OrgData, p: Period, keyFn: (d: Date) => string) {
  const s = slice(data, p); const completed = s.orders.filter((o) => o.status === 'completed');
  const map = new Map<string, { date: string; revenue: number; orders: number }>();
  const orderKey = new Map<string, string>();
  for (const o of completed) {
    const k = keyFn(new Date(o.orderedAt)); orderKey.set(String(o._id), k);
    const row = map.get(k) || { date: k, revenue: 0, orders: 0 };
    row.orders += 1; row.revenue = round2(row.revenue - (o.discount || 0)); map.set(k, row);
  }
  for (const it of s.items) { const k = orderKey.get(String(it.orderId)); if (k) map.get(k)!.revenue = round2(map.get(k)!.revenue + it.lineTotal); }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}
const groupSum = (rows: any[], key: string, val: (r: any) => number) => {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r[key] || 'Unknown', round2((m.get(r[key] || 'Unknown') || 0) + val(r)));
  return [...m.entries()].map(([k, v]) => ({ [key]: k, revenue: v })).sort((a: any, b: any) => b.revenue - a.revenue);
};
export function salesView(data: OrgData, p: Period) {
  const s = slice(data, p); const fin = computeFinance(s);
  const prevFin = computeFinance(slice(data, prevPeriod(p)));
  const completedIds = new Set(s.orders.filter((o) => o.status === 'completed').map((o) => String(o._id)));
  const items = s.items.filter((i) => completedIds.has(String(i.orderId)));
  const orderById = new Map(s.orders.map((o) => [String(o._id), o]));
  const byChannelRows = items.map((i) => ({ channel: orderById.get(String(i.orderId))?.channel, v: i.lineTotal }));
  const byCityRows = items.map((i) => ({ city: orderById.get(String(i.orderId))?.city, v: i.lineTotal }));
  const reasonMap = new Map<string, { reason: string; count: number; amount: number }>();
  for (const r of s.returns.filter((x) => x.status === 'completed')) {
    const row = reasonMap.get(r.reason) || { reason: r.reason, count: 0, amount: 0 };
    row.count += 1; row.amount = round2(row.amount + r.amount); reasonMap.set(r.reason, row);
  }
  return {
    period: { from: p.from.toISOString(), to: p.to.toISOString() },
    totals: { grossRevenue: fin.grossRevenue, discounts: fin.discounts, returnsValue: fin.returnsValue,
      netRevenue: fin.netRevenue, totalOrders: fin.completedOrders, aov: fin.aov },
    daily: bucketTrend(data, p, isoDay),
    weekly: bucketTrend(data, p, (d) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() - x.getUTCDay()); return isoDay(x); }),
    monthly: bucketTrend(data, p, (d) => d.toISOString().slice(0, 7)),
    byCategory: groupSum(items, 'category', (i) => i.lineTotal),
    byChannel: groupSum(byChannelRows, 'channel', (r) => r.v),
    byCity: groupSum(byCityRows, 'city', (r) => r.v),
    returns: { count: fin.completedReturns, amount: fin.returnsValue, rate: fin.returnRate, byReason: [...reasonMap.values()] },
    comparison: { current: { netRevenue: fin.netRevenue, totalOrders: fin.completedOrders },
      previous: { netRevenue: prevFin.netRevenue, totalOrders: prevFin.completedOrders },
      deltaPct: pctChange(fin.netRevenue, prevFin.netRevenue) },
  };
}
export function productsView(data: OrgData, p: Period) {
  const rows = productRows(data, p);
  return { products: rows, summary: {
    bestSellers: rows.slice(0, 10),
    slowMoving: rows.filter((r) => r.unitsSold <= 2).slice(0, 20),
    lossMaking: rows.filter((r) => r.profit < 0),
    highReturns: rows.filter((r) => r.returnRate >= 10).sort((a, b) => b.returnRate - a.returnRate),
    attention: rows.filter((r) => r.status !== 'healthy').slice(0, 20),
  } };
}
function quintileScores(values: number[], invert = false): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  return values.map((v) => {
    const rank = sorted.filter((x) => x <= v).length / Math.max(1, sorted.length);
    const score = Math.max(1, Math.min(5, Math.ceil(rank * 5)));
    return invert ? 6 - score : score;
  });
}
export function customersView(data: OrgData, p: Period) {
  const s = slice(data, p); const completed = s.orders.filter((o) => o.status === 'completed');
  const itemRevenue = new Map<string, number>();
  for (const it of s.items) itemRevenue.set(String(it.orderId), round2((itemRevenue.get(String(it.orderId)) || 0) + it.lineTotal));
  const byCustomer = new Map<string, { customer: any; orders: any[]; monetary: number; last: number }>();
  for (const c of data.customers) byCustomer.set(String(c._id), { customer: c, orders: [], monetary: 0, last: 0 });
  for (const o of completed) {
    const entry = byCustomer.get(String(o.customerId)); if (!entry) continue;
    entry.orders.push(o);
    entry.monetary = round2(entry.monetary + (itemRevenue.get(String(o._id)) || 0) - (o.discount || 0));
    entry.last = Math.max(entry.last, +new Date(o.orderedAt));
  }
  const active = [...byCustomer.values()].filter((e) => e.orders.length > 0);
  const recency = active.map((e) => Math.max(0, Math.floor((p.to.getTime() - e.last) / 86400000)));
  const freq = active.map((e) => e.orders.length); const monetary = active.map((e) => e.monetary);
  const rS = quintileScores(recency, true); const fS = quintileScores(freq); const mS = quintileScores(monetary);
  const rfm = active.map((e, i) => {
    const segment = rS[i] >= 4 && fS[i] >= 4 ? 'Champions' : fS[i] >= 4 ? 'Loyal'
      : rS[i] >= 4 ? 'New / Promising' : rS[i] <= 2 && fS[i] >= 3 ? 'At Risk' : rS[i] <= 2 ? 'Lost / Hibernating' : 'Regular';
    // Heuristic only (labelled): ML churn lives in ai-service.
    const churnScore = round2(Math.min(0.97, Math.max(0.02,
      (recency[i] / 365) * 0.65 + (freq[i] <= 1 ? 0.2 : freq[i] === 2 ? 0.1 : 0) + (rS[i] <= 2 ? 0.1 : 0))));
    return { customerId: String(e.customer._id), name: e.customer.name, recencyDays: recency[i],
      frequency: freq[i], monetary: monetary[i], rScore: rS[i], fScore: fS[i], mScore: mS[i], segment,
      churnRisk: churnScore >= 0.6 ? 'high' : churnScore >= 0.35 ? 'medium' : 'low', churnScore,
      churnMethod: 'heuristic (recency/frequency); use ML churn prediction for model-based risk' };
  }).sort((a, b) => b.monetary - a.monetary);
  const segMap = new Map<string, { segment: string; count: number; revenue: number }>();
  for (const r of rfm) { const row = segMap.get(r.segment) || { segment: r.segment, count: 0, revenue: 0 };
    row.count += 1; row.revenue = round2(row.revenue + r.monetary); segMap.set(r.segment, row); }
  const repeat = active.filter((e) => e.orders.length > 1).length;
  const monthMap = new Map<string, Set<string>>(); const repeatMonth = new Map<string, Set<string>>();
  const seen = new Set<string>();
  for (const o of [...completed].sort((a, b) => +new Date(a.orderedAt) - +new Date(b.orderedAt))) {
    const month = new Date(o.orderedAt).toISOString().slice(0, 7); const cid = String(o.customerId);
    if (!monthMap.has(month)) monthMap.set(month, new Set());
    monthMap.get(month)!.add(cid);
    if (seen.has(cid)) { if (!repeatMonth.has(month)) repeatMonth.set(month, new Set()); repeatMonth.get(month)!.add(cid); }
    seen.add(cid);
  }
  return {
    summary: { total: data.customers.length, repeatCustomers: repeat,
      repeatRate: active.length ? round2((repeat / active.length) * 100) : 0,
      avgFrequency: active.length ? round2(freq.reduce((a, b) => a + b, 0) / active.length) : 0,
      avgLifetimeValue: active.length ? round2(monetary.reduce((a, b) => a + b, 0) / active.length) : 0 },
    segments: [...segMap.values()], rfm,
    churnRisk: [...rfm].sort((a, b) => b.churnScore - a.churnScore).slice(0, 20),
    retention: [...monthMap.entries()].sort().map(([month, set]) => ({ month, activeCustomers: set.size,
      repeatCustomers: repeatMonth.get(month)?.size || 0 })),
  };
}
export function financialView(data: OrgData, p: Period) {
  const s = slice(data, p); const fin: FinanceResult = computeFinance(s);
  const prev = computeFinance(slice(data, prevPeriod(p)));
  const expMap = new Map<string, number>();
  for (const e of s.expenses) expMap.set(e.category, round2((expMap.get(e.category) || 0) + e.amount));
  const daily = bucketTrend(data, p, isoDay);
  const expByDay = new Map<string, number>();
  for (const e of s.expenses) { const d = isoDay(new Date(e.incurredAt)); expByDay.set(d, round2((expByDay.get(d) || 0) + e.amount)); }
  const marginRatio = fin.netRevenue ? fin.grossProfit / fin.netRevenue : 0;
  return {
    period: { from: p.from.toISOString(), to: p.to.toISOString() },
    revenue: { gross: fin.grossRevenue, discounts: fin.discounts, returns: fin.returnsValue, net: fin.netRevenue },
    cogs: fin.cogs, grossProfit: fin.grossProfit, grossMarginPct: fin.grossMarginPct,
    expenses: { total: fin.expensesTotal, byCategory: [...expMap.entries()].map(([category, amount]) => ({ category, amount })) },
    netProfit: fin.netProfit, netMarginPct: fin.netMarginPct, netProfitNote: fin.netProfitNote,
    trend: daily.map((d) => ({ date: d.date, revenue: d.revenue,
      grossProfit: round2(d.revenue * marginRatio), expenses: expByDay.get(d.date) || 0 })),
    comparison: { current: { netRevenue: fin.netRevenue, grossProfit: fin.grossProfit, netProfit: fin.netProfit },
      previous: { netRevenue: prev.netRevenue, grossProfit: prev.grossProfit, netProfit: prev.netProfit },
      deltaPct: pctChange(fin.netRevenue, prev.netRevenue) },
  };
}
export async function buildSnapshot(data: OrgData, p: Period, organizationId: string) {
  const ov = await overview(data, p, organizationId);
  const rows = productRows(data, p); const cust = customersView(data, p);
  const fin = financialView(data, p); const sales = salesView(data, p);
  return {
    period: ov.period, kpis: ov.kpis, previousKpis: ov.previous, revenueTrend: ov.revenueTrend,
    salesByCategory: ov.salesByCategory, products: rows.slice(0, 50),
    customers: { summary: cust.summary, segments: cust.segments, churnRisk: cust.churnRisk },
    financial: fin,
    inventory: { lowStock: rows.filter((r) => r.stock <= 10).slice(0, 20),
      overstock: rows.filter((r) => r.stock >= 150 && r.unitsSold <= 5).slice(0, 20) },
    returns: sales.returns,
  };
}
