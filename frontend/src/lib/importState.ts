let heldFile: File | null = null;
export const setImportFile = (f: File | null) => { heldFile = f; };
export const getImportFile = () => heldFile;
export const DATASET_TYPES = [
  { value: 'products', label: 'Products', fields: ['sku', 'name', 'category', 'price', 'cost', 'stock'] },
  { value: 'customers', label: 'Customers', fields: ['name', 'email', 'phone', 'city', 'segment'] },
  { value: 'orders', label: 'Orders (sales)', fields: ['orderNumber', 'customerName', 'customerEmail', 'sku', 'productName', 'category', 'quantity', 'unitPrice', 'unitCost', 'discount', 'channel', 'city', 'status', 'orderedAt'] },
  { value: 'inventory', label: 'Inventory', fields: ['sku', 'stock', 'reorderLevel', 'warehouse'] },
  { value: 'returns', label: 'Returns', fields: ['orderNumber', 'sku', 'quantity', 'amount', 'unitCost', 'reason', 'status', 'returnedAt'] },
  { value: 'expenses', label: 'Expenses', fields: ['category', 'amount', 'description', 'incurredAt'] },
] as const;
export const fieldsFor = (type: string): string[] =>
  [...(DATASET_TYPES.find((t) => t.value === type)?.fields || [])];
