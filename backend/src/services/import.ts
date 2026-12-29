import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { IMPORT_SCHEMAS, DatasetType, suggestMapping } from './importSchemas';
import { sanitizeString, round2 } from '../utils/helpers';
import { badRequest } from '../utils/errors';
import { Dataset, Product, Customer, Order, OrderItem, Inventory, Return, Expense } from '../models';

/**
 * Imported file content is UNTRUSTED DATA ONLY: values are sanitized strings/numbers,
 * never executed, and never treated as instructions (prompt-injection guard) — including
 * when later included in AI snapshots, where they remain plain data fields.
 */
export type Row = Record<string, unknown>;
export function parseFile(buffer: Buffer, fileName: string): Row[] {
  const ext = fileName.toLowerCase().split('.').pop();
  let rows: Row[] = [];
  if (ext === 'csv' || ext === 'txt') {
    const parsed = Papa.parse<Row>(buffer.toString('utf8'), { header: true, skipEmptyLines: true });
    rows = parsed.data;
  } else if (ext === 'xlsx' || ext === 'xls') {
    const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    rows = XLSX.utils.sheet_to_json<Row>(sheet, { defval: '' });
  } else if (ext === 'json') {
    const data = JSON.parse(buffer.toString('utf8'));
    if (!Array.isArray(data)) throw badRequest('JSON import must be an array of objects');
    rows = data;
  } else {
    throw badRequest('Unsupported file type. Use CSV, XLSX or JSON.');
  }
  if (rows.length > 50000) throw badRequest('File exceeds 50,000 row limit');
  return rows.map((r) => {
    const out: Row = {};
    for (const [k, v] of Object.entries(r || {})) out[sanitizeString(k, 100)] = v instanceof Date ? v.toISOString() : v;
    return out;
  });
}
export function previewRows(type: DatasetType, rows: Row[]) {
  const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const missingByColumn: Record<string, number> = {};
  for (const c of columns) missingByColumn[c] = rows.filter((r) => r[c] === '' || r[c] === null || r[c] === undefined).length;
  const seen = new Set<string>(); let duplicateRows = 0;
  for (const r of rows) { const k = JSON.stringify(r); if (seen.has(k)) duplicateRows++; else seen.add(k); }
  const totalCells = Math.max(1, rows.length * Math.max(1, columns.length));
  const missing = Object.values(missingByColumn).reduce((a, b) => a + b, 0);
  const completeness = 1 - missing / totalCells;
  const dupRatio = rows.length ? duplicateRows / rows.length : 0;
  const suggestedMapping = suggestMapping(type, columns);
  const required = Object.entries(IMPORT_SCHEMAS[type]).filter(([, d]) => d.required).map(([f]) => f);
  const mappedRequired = required.filter((f) => suggestedMapping[f]).length;
  const coverage = required.length ? mappedRequired / required.length : 1;
  const score = Math.round(Math.max(0, Math.min(100, completeness * 55 + (1 - dupRatio) * 20 + coverage * 25)));
  const explanation = [
    `Completeness ${(completeness * 100).toFixed(1)}% of cells filled (${missing} missing of ${totalCells}).`,
    `${duplicateRows} exact duplicate row(s) out of ${rows.length}.`,
    `${mappedRequired}/${required.length} required fields auto-mapped by column-name matching.`,
    'Score = 55% completeness + 20% uniqueness + 25% required-field mapping coverage.',
  ];
  return { type, columns, sampleRows: rows.slice(0, 10), rowCount: rows.length, missingByColumn,
    duplicateRows, quality: { score, explanation }, suggestedMapping };
}
export function coerceRow(type: DatasetType, row: Row, mapping: Record<string, string>):
  { values: Record<string, any>; errors: string[] } {
  const values: Record<string, any> = {}; const errors: string[] = [];
  for (const [field, def] of Object.entries(IMPORT_SCHEMAS[type])) {
    const col = mapping[field];
    const raw = col ? row[col] : undefined;
    if (raw === undefined || raw === null || raw === '') {
      if (def.required) errors.push(`Missing required field ${field}`);
      continue;
    }
    if (def.type === 'number') {
      const n = Number(String(raw).replace(/[,₹$]/g, ''));
      if (!Number.isFinite(n) || n < 0) errors.push(`Field ${field} must be a non-negative number`);
      else values[field] = n;
    } else if (def.type === 'date') {
      const d = new Date(String(raw));
      if (Number.isNaN(d.getTime())) errors.push(`Field ${field} must be a valid date`);
      else values[field] = d;
    } else {
      values[field] = sanitizeString(raw);
    }
  }
  return { values, errors };
}

export async function importRows(opts: {
  organizationId: string; userId: string; type: DatasetType; fileName: string;
  rows: Row[]; mapping: Record<string, string>;
}) {
  const { organizationId, type, rows, mapping } = opts;
  const preview = previewRows(type, rows);
  const dataset = await Dataset.create({
    organizationId, type, fileName: sanitizeString(opts.fileName, 200), rowCount: rows.length,
    qualityScore: preview.quality.score, source: 'imported', status: 'active', mapping, createdBy: opts.userId,
  });
  const base = { organizationId, source: 'imported' as const, datasetId: dataset._id };
  const errors: { row: number; message: string }[] = [];
  let imported = 0; let duplicatesSkipped = 0;
  const seenKeys = new Set<string>();
  for (let i = 0; i < rows.length; i++) {
    const { values: v, errors: rowErrors } = coerceRow(type, rows[i], mapping);
    if (rowErrors.length) { errors.push({ row: i + 2, message: rowErrors.join('; ') }); continue; }
    try {
      const key = String(v.sku || v.email || v.orderNumber || JSON.stringify(v));
      const naturalKey = `${type}:${key}`;
      let exists = seenKeys.has(naturalKey);
      if (!exists && type === 'products') exists = !!(await Product.findOne({ organizationId, sku: v.sku }).lean());
      if (!exists && type === 'inventory') exists = !!(await Inventory.findOne({ organizationId, sku: v.sku }).lean());
      if (!exists && (type === 'orders' || type === 'sales')) exists = !!(await Order.findOne({ organizationId, orderNumber: v.orderNumber }).lean());
      if (!exists && type === 'customers' && v.email) exists = !!(await Customer.findOne({ organizationId, email: v.email.toLowerCase() }).lean());
      if (exists && ['products', 'inventory', 'orders', 'sales', 'customers'].includes(type)) { duplicatesSkipped++; continue; }
      seenKeys.add(naturalKey);
      if (type === 'products') await Product.create({ ...base, category: 'General', stock: 0, ...v });
      else if (type === 'customers') await Customer.create({ ...base, ...v, email: (v.email || '').toLowerCase() });
      else if (type === 'inventory') {
        const product = await Product.findOne({ organizationId, sku: v.sku }).lean();
        await Inventory.create({ ...base, ...v, productId: product?._id });
        if (product) await Product.updateOne({ _id: product._id, organizationId }, { stock: v.stock });
      } else if (type === 'returns') {
        const order = v.orderNumber ? await Order.findOne({ organizationId, orderNumber: v.orderNumber }).lean() : null;
        const product = v.sku ? await Product.findOne({ organizationId, sku: v.sku }).lean() : null;
        await Return.create({ ...base, quantity: 1, unitCost: product?.cost || 0, reason: 'Other',
          ...v, orderId: order?._id, productId: product?._id,
          status: ['completed', 'pending', 'rejected'].includes(v.status) ? v.status : 'completed' });
      } else if (type === 'expenses') await Expense.create({ ...base, description: '', ...v });
      else { // orders / sales
        let customer = v.customerEmail ? await Customer.findOne({ organizationId, email: v.customerEmail.toLowerCase() }).lean() : null;
        if (!customer && v.customerName) {
          customer = await Customer.create({ ...base, name: v.customerName, email: (v.customerEmail || '').toLowerCase(), city: v.city || '' });
        }
        const qty = v.quantity || 1; const unitPrice = v.unitPrice || 0; const unitCost = v.unitCost || 0;
        const gross = round2(qty * unitPrice); const discount = v.discount || 0;
        const product = v.sku ? await Product.findOne({ organizationId, sku: v.sku }).lean() : null;
        const order = await Order.create({ ...base, orderNumber: v.orderNumber, customerId: customer?._id,
          customerName: v.customerName || customer?.name || '', channel: v.channel || 'Imported', city: v.city || customer?.city || '',
          status: ['completed', 'pending', 'cancelled'].includes(v.status) ? v.status : 'completed',
          discount, grossTotal: gross, total: round2(gross - discount), orderedAt: v.orderedAt });
        if (unitPrice > 0 || v.sku) {
          await OrderItem.create({ ...base, orderId: order._id, productId: product?._id, sku: v.sku || '',
            productName: v.productName || product?.name || '', category: v.category || product?.category || 'General',
            quantity: qty, unitPrice, unitCost: unitCost || product?.cost || 0, lineTotal: gross, orderedAt: v.orderedAt });
        }
      }
      imported++;
    } catch (e: any) {
      if (e?.code === 11000) duplicatesSkipped++;
      else errors.push({ row: i + 2, message: sanitizeString(e?.message || 'Import failed', 300) });
    }
  }
  dataset.importedCount = imported; dataset.duplicateCount = duplicatesSkipped; dataset.errorCount = errors.length;
  await dataset.save();
  return { dataset: serializeDataset(dataset), imported, duplicatesSkipped, errors: errors.slice(0, 200) };
}
export const serializeDataset = (d: any) => ({ id: String(d._id), type: d.type, fileName: d.fileName,
  rowCount: d.rowCount, importedCount: d.importedCount, duplicateCount: d.duplicateCount,
  errorCount: d.errorCount, qualityScore: d.qualityScore, source: d.source, status: d.status, createdAt: d.createdAt });

export async function rollbackDataset(organizationId: string, datasetId: string) {
  const dataset = await Dataset.findOne({ _id: datasetId, organizationId });
  if (!dataset) return null;
  const f = { organizationId, datasetId };
  const results = await Promise.all([Product.deleteMany(f), Customer.deleteMany(f), Order.deleteMany(f),
    OrderItem.deleteMany(f), Inventory.deleteMany(f), Return.deleteMany(f), Expense.deleteMany(f)]);
  dataset.status = 'rolled_back'; await dataset.save();
  return { dataset: serializeDataset(dataset), deleted: results.reduce((s, r) => s + (r.deletedCount || 0), 0) };
}
export async function datasetRecordsCsv(organizationId: string, dataset: any): Promise<string> {
  const f = { organizationId, datasetId: dataset._id };
  const modelByType: Record<string, any> = { products: Product, customers: Customer, orders: Order, sales: Order,
    inventory: Inventory, returns: Return, expenses: Expense };
  const records = await modelByType[dataset.type].find(f).lean();
  const clean = records.map((r: any) => { const { __v: _v, ...rest } = r; return { ...rest, _id: String(r._id) }; });
  return Papa.unparse(clean.length ? clean : [{ note: 'No records (rolled back or empty)' }]);
}
