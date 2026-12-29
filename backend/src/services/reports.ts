import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import Papa from 'papaparse';
import { OrgData, Period, overview, salesView, productsView, customersView, financialView } from './analytics';
import { badRequest } from '../utils/errors';

export const REPORT_TYPES = ['executive_summary', 'sales', 'products', 'customers', 'financial', 'inventory', 'returns', 'predictive', 'complete'] as const;
export type ReportType = typeof REPORT_TYPES[number];
export type ReportFormat = 'pdf' | 'csv' | 'xlsx';

interface ReportContent { title: string; summary: string[]; headers: string[]; rows: (string | number)[][] }
export async function buildReportContent(type: ReportType, data: OrgData, p: Period, organizationId: string): Promise<ReportContent> {
  const periodLabel = `${p.from.toISOString().slice(0, 10)} to ${p.to.toISOString().slice(0, 10)}`;
  if (type === 'executive_summary') {
    const ov = await overview(data, p, organizationId);
    return { title: 'Executive Summary', headers: ['Metric', 'Value'],
      summary: [`Period: ${periodLabel}`, `Health score ${ov.health.score}/100 — ${ov.health.summary}`,
        `Data source: ${ov.dataSource.label}.`, ...ov.health.factors.map((f) => `${f.label}: ${f.detail}`)],
      rows: Object.entries(ov.kpis).map(([k, v]) => [k, v === null ? 'n/a (no expenses)' : v as number]) };
  }
  if (type === 'sales') {
    const s = salesView(data, p);
    return { title: 'Sales Report', headers: ['Date', 'Net revenue', 'Orders'],
      summary: [`Period: ${periodLabel}`, `Gross ${s.totals.grossRevenue}, discounts ${s.totals.discounts}, returns ${s.totals.returnsValue}, net ${s.totals.netRevenue}.`,
        `Completed orders ${s.totals.totalOrders}, AOV ${s.totals.aov}.`],
      rows: s.daily.map((d) => [d.date, d.revenue, d.orders]) };
  }
  if (type === 'products') {
    const v = productsView(data, p);
    return { title: 'Product Report', headers: ['SKU', 'Name', 'Category', 'Price', 'Cost', 'Stock', 'Units sold', 'Revenue', 'Profit', 'Return %', 'Status'],
      summary: [`Period: ${periodLabel}`, `${v.summary.lossMaking.length} loss-making, ${v.summary.highReturns.length} high-return product(s).`],
      rows: v.products.map((r) => [r.sku, r.name, r.category, r.price, r.cost, r.stock, r.unitsSold, r.revenue, r.profit, r.returnRate, r.status]) };
  }
  if (type === 'customers') {
    const v = customersView(data, p);
    return { title: 'Customer Report', headers: ['Customer', 'Recency (days)', 'Frequency', 'Monetary', 'Segment', 'Churn risk (heuristic)'],
      summary: [`Period: ${periodLabel}`, `Total customers ${v.summary.total}, repeat rate ${v.summary.repeatRate}%, avg lifetime value ${v.summary.avgLifetimeValue}.`],
      rows: v.rfm.map((r) => [r.name, r.recencyDays, r.frequency, r.monetary, r.segment, r.churnRisk]) };
  }
  if (type === 'financial') {
    const v = financialView(data, p);
    return { title: 'Financial Report', headers: ['Line', 'Amount'],
      summary: [`Period: ${periodLabel}`, v.netProfitNote || `Net profit ${v.netProfit} (margin ${v.netMarginPct}%).`],
      rows: [['Gross revenue', v.revenue.gross], ['Discounts', -v.revenue.discounts], ['Returns', -v.revenue.returns],
        ['Net revenue', v.revenue.net], ['COGS', -v.cogs], ['Gross profit', v.grossProfit],
        ...v.expenses.byCategory.map((e) => [`Expense: ${e.category}`, -e.amount] as (string | number)[]),
        ['Net profit', v.netProfit === null ? 'n/a (no expenses)' : v.netProfit]] };
  }
  if (type === 'inventory') {
    const v = productsView(data, p);
    const rows = [...v.products].sort((a, b) => a.stock - b.stock);
    return { title: 'Inventory Report', headers: ['SKU', 'Name', 'Stock', 'Units sold', 'Status'],
      summary: [`${rows.filter((r) => r.stock <= 10).length} product(s) at or below 10 units.`],
      rows: rows.map((r) => [r.sku, r.name, r.stock, r.unitsSold, r.status]) };
  }
  if (type === 'returns') {
    const s = salesView(data, p);
    return { title: 'Returns Report', headers: ['Reason', 'Count', 'Amount'],
      summary: [`Period: ${periodLabel}`, `${s.returns.count} completed returns worth ${s.returns.amount} (rate ${s.returns.rate}%).`],
      rows: s.returns.byReason.map((r) => [r.reason, r.count, r.amount]) };
  }
  if (type === 'predictive') {
    const s = salesView(data, p);
    const daily = s.daily.filter((d) => d.revenue > 0);
    const n = daily.length;
    const xs = daily.map((_, i) => i); const ys = daily.map((d) => d.revenue);
    const mx = xs.reduce((a, b) => a + b, 0) / Math.max(n, 1); const my = ys.reduce((a, b) => a + b, 0) / Math.max(n, 1);
    const denom = xs.reduce((a, x) => a + (x - mx) ** 2, 0) || 1;
    const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / denom;
    const intercept = my - slope * mx;
    const rows = Array.from({ length: 30 }, (_, h) => {
      const idx = n + h; const predicted = Math.max(0, Math.round((intercept + slope * idx) * 100) / 100);
      const date = new Date(p.to.getTime() + (h + 1) * 86400000).toISOString().slice(0, 10);
      return [date, predicted] as (string | number)[];
    });
    return { title: 'Predictive Analytics Report', headers: ['Date', 'Forecast net revenue (estimate)'],
      summary: [`Period: ${periodLabel}`, 'Method: ordinary least-squares linear trend on daily net revenue in the period; 30-day projection. Estimate only, not a guarantee — use Predictive Analytics page for the ML forecast with MAE/RMSE/MAPE and confidence interval.'],
      rows };
  }
  if (type === 'complete') {
    const ov = await overview(data, p, organizationId);
    const fin = financialView(data, p);
    const prod = productsView(data, p);
    return { title: 'Complete Business Intelligence Report', headers: ['Section', 'Item', 'Value'],
      summary: [`Period: ${periodLabel}`, `Health score ${ov.health.score}/100 — ${ov.health.summary}`, `Data source: ${ov.dataSource.label}.`,
        fin.netProfitNote || `Net profit ${fin.netProfit} (margin ${fin.netMarginPct}%).`],
      rows: [
        ...Object.entries(ov.kpis).map(([k, v]) => ['Overview', k, v === null ? 'n/a (no expenses)' : v] as (string | number)[]),
        ['Financial', 'Gross profit', fin.grossProfit], ['Financial', 'Expenses', fin.expenses.total],
        ['Financial', 'Net profit', fin.netProfit === null ? 'n/a (no expenses)' : fin.netProfit],
        ...prod.summary.bestSellers.slice(0, 10).map((r) => ['Top products', `${r.sku} ${r.name}`, r.revenue] as (string | number)[]),
        ...prod.summary.attention.slice(0, 10).map((r) => ['Needs attention', `${r.sku} ${r.name}`, r.status] as (string | number)[]),
      ] };
  }
  throw badRequest(`Unknown report type ${type}`);
}
function toPdf(content: ReportContent): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4', layout: content.headers.length > 6 ? 'landscape' : 'portrait' });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject);
    doc.fontSize(18).text(`BizAgent AI — ${content.title}`, { underline: false });
    doc.moveDown(0.5).fontSize(10);
    for (const line of content.summary) doc.text(line);
    doc.moveDown();
    const colW = (doc.page.width - 80) / content.headers.length;
    const drawRow = (cells: (string | number)[], bold = false) => {
      if (doc.y > doc.page.height - 60) doc.addPage();
      const y = doc.y; doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
      cells.forEach((cell, i) => doc.text(String(cell), 40 + i * colW, y, { width: colW - 4, ellipsis: true }));
      doc.y = y + 14; doc.x = 40;
    };
    drawRow(content.headers, true);
    for (const row of content.rows.slice(0, 500)) drawRow(row);
    if (content.rows.length > 500) doc.text(`… ${content.rows.length - 500} more rows in CSV/XLSX export.`);
    doc.end();
  });
}
async function toXlsx(content: ReportContent): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(content.title.slice(0, 31));
  ws.addRow([`BizAgent AI — ${content.title}`]);
  for (const line of content.summary) ws.addRow([line]);
  ws.addRow([]);
  ws.addRow(content.headers).font = { bold: true };
  for (const row of content.rows) ws.addRow(row);
  ws.columns.forEach((c) => { c.width = 18; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}
export async function generateReportFile(type: ReportType, format: ReportFormat, data: OrgData, p: Period, organizationId: string) {
  const content = await buildReportContent(type, data, p, organizationId);
  const fileName = `bizagent-${type}-${new Date().toISOString().slice(0, 10)}.${format}`;
  if (format === 'pdf') return { buffer: await toPdf(content), fileName, contentType: 'application/pdf' };
  if (format === 'xlsx') return { buffer: await toXlsx(content), fileName,
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  const csv = Papa.unparse([content.headers, ...content.rows]);
  return { buffer: Buffer.from(csv, 'utf8'), fileName, contentType: 'text/csv' };
}
