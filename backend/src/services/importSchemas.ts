/** Internal fields per dataset type (mirrored in frontend mapping UI). */
export type DatasetType = 'sales' | 'products' | 'customers' | 'orders' | 'inventory' | 'returns' | 'expenses';
export interface FieldDef { required?: boolean; type: 'string' | 'number' | 'date'; aliases: string[] }
export const IMPORT_SCHEMAS: Record<DatasetType, Record<string, FieldDef>> = {
  products: {
    sku: { required: true, type: 'string', aliases: ['sku', 'product_code', 'item_code', 'code'] },
    name: { required: true, type: 'string', aliases: ['name', 'product_name', 'title', 'item'] },
    category: { type: 'string', aliases: ['category', 'cat', 'group'] },
    price: { required: true, type: 'number', aliases: ['price', 'selling_price', 'mrp', 'rate'] },
    cost: { required: true, type: 'number', aliases: ['cost', 'cost_price', 'purchase_price', 'cogs'] },
    stock: { type: 'number', aliases: ['stock', 'quantity', 'qty', 'inventory', 'units'] },
  },
  customers: {
    name: { required: true, type: 'string', aliases: ['name', 'customer_name', 'customer'] },
    email: { type: 'string', aliases: ['email', 'e_mail', 'mail'] },
    phone: { type: 'string', aliases: ['phone', 'mobile', 'contact', 'telephone'] },
    city: { type: 'string', aliases: ['city', 'town', 'location'] },
    segment: { type: 'string', aliases: ['segment', 'type', 'group'] },
  },
  orders: {
    orderNumber: { required: true, type: 'string', aliases: ['order_number', 'order_id', 'order_no', 'invoice', 'id'] },
    customerName: { type: 'string', aliases: ['customer_name', 'customer', 'buyer'] },
    customerEmail: { type: 'string', aliases: ['customer_email', 'email'] },
    sku: { type: 'string', aliases: ['sku', 'product_code'] },
    productName: { type: 'string', aliases: ['product_name', 'product', 'item'] },
    category: { type: 'string', aliases: ['category'] },
    quantity: { type: 'number', aliases: ['quantity', 'qty', 'units'] },
    unitPrice: { type: 'number', aliases: ['unit_price', 'price', 'rate'] },
    unitCost: { type: 'number', aliases: ['unit_cost', 'cost', 'cost_price'] },
    discount: { type: 'number', aliases: ['discount', 'discount_amount'] },
    channel: { type: 'string', aliases: ['channel', 'source_channel', 'platform'] },
    city: { type: 'string', aliases: ['city', 'location'] },
    status: { type: 'string', aliases: ['status', 'order_status'] },
    orderedAt: { required: true, type: 'date', aliases: ['ordered_at', 'order_date', 'date', 'created_at'] },
  },
  sales: {}, // alias of orders, filled below
  inventory: {
    sku: { required: true, type: 'string', aliases: ['sku', 'product_code', 'code'] },
    stock: { required: true, type: 'number', aliases: ['stock', 'quantity', 'qty', 'units'] },
    reorderLevel: { type: 'number', aliases: ['reorder_level', 'reorder', 'min_stock'] },
    warehouse: { type: 'string', aliases: ['warehouse', 'location', 'store'] },
  },
  returns: {
    orderNumber: { type: 'string', aliases: ['order_number', 'order_id', 'order_no'] },
    sku: { type: 'string', aliases: ['sku', 'product_code'] },
    quantity: { type: 'number', aliases: ['quantity', 'qty'] },
    amount: { required: true, type: 'number', aliases: ['amount', 'refund_amount', 'value', 'refund'] },
    unitCost: { type: 'number', aliases: ['unit_cost', 'cost'] },
    reason: { type: 'string', aliases: ['reason', 'return_reason'] },
    status: { type: 'string', aliases: ['status'] },
    returnedAt: { required: true, type: 'date', aliases: ['returned_at', 'return_date', 'date'] },
  },
  expenses: {
    category: { required: true, type: 'string', aliases: ['category', 'type', 'head'] },
    amount: { required: true, type: 'number', aliases: ['amount', 'value', 'cost'] },
    description: { type: 'string', aliases: ['description', 'note', 'details'] },
    incurredAt: { required: true, type: 'date', aliases: ['incurred_at', 'expense_date', 'date'] },
  },
};
IMPORT_SCHEMAS.sales = IMPORT_SCHEMAS.orders;
export const DATASET_TYPES = Object.keys(IMPORT_SCHEMAS) as DatasetType[];
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
export function suggestMapping(type: DatasetType, columns: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const [field, def] of Object.entries(IMPORT_SCHEMAS[type])) {
    const candidates = [field, ...def.aliases].map(norm);
    const col = columns.find((c) => candidates.includes(norm(c)));
    if (col) mapping[field] = col;
  }
  return mapping;
}
