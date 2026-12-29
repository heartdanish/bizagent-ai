import { mulberry32, round2 } from '../utils/helpers';
import { Product, Customer, Order, OrderItem, Inventory, Return, Expense } from '../models';

/** Pure, deterministic demo data (mulberry32 seed 42). source='demo' on every record; clearly labelled, never mixed silently. */
export interface DemoData {
  products: any[]; customers: any[]; orders: any[]; orderItems: any[];
  inventory: any[]; returns: any[]; expenses: any[];
}
const CATEGORIES: Record<string, string[]> = {
  Electronics: ['Wireless Earbuds', 'Bluetooth Speaker', 'Smart Watch', 'USB-C Hub', 'Power Bank', 'Webcam', 'Mechanical Keyboard', 'Noise-Cancel Headphones'],
  Home: ['Ceramic Dinner Set', 'LED Desk Lamp', 'Cotton Bedsheet', 'Air Purifier Filter', 'Storage Box', 'Electric Kettle', 'Wall Clock', 'Cushion Cover'],
  Fashion: ['Cotton T-Shirt', 'Denim Jacket', 'Running Shoes', 'Leather Wallet', 'Sunglasses', 'Canvas Backpack', 'Formal Shirt', 'Sports Cap'],
  Beauty: ['Vitamin C Serum', 'Herbal Shampoo', 'Matte Lipstick', 'Sunscreen SPF50', 'Face Wash', 'Hair Oil', 'Body Lotion', 'Perfume 50ml'],
  Grocery: ['Organic Honey 500g', 'Basmati Rice 5kg', 'Almonds 500g', 'Green Tea 250g', 'Cold-Pressed Oil 1L', 'Dates 500g', 'Spice Combo', 'Oats 1kg'],
  Fitness: ['Yoga Mat', 'Dumbbell Pair 5kg', 'Resistance Bands', 'Skipping Rope', 'Gym Gloves', 'Water Bottle 1L', 'Foam Roller', 'Fitness Tracker Band'],
};
const FIRST = ['Aarav', 'Priya', 'Rahul', 'Sneha', 'Vikram', 'Ananya', 'Karan', 'Meera', 'Arjun', 'Divya', 'Rohan', 'Kavya', 'Nikhil', 'Pooja', 'Aditya', 'Shruti', 'Manish', 'Neha', 'Varun', 'Isha'];
const LAST = ['Sharma', 'Patel', 'Kumar', 'Singh', 'Gupta', 'Verma', 'Reddy', 'Nair', 'Mehta', 'Joshi', 'Rao', 'Iyer', 'Das', 'Khan', 'Chopra', 'Malhotra', 'Pillai', 'Bose'];
const CITIES = ['Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad', 'Chennai', 'Pune', 'Kolkata', 'Ahmedabad', 'Jaipur', 'Lucknow'];
const CHANNELS = ['Online', 'Marketplace', 'Retail Store', 'Mobile App'];
const REASONS = ['Damaged item', 'Wrong size', 'Changed mind', 'Quality issue', 'Late delivery', 'Wrong item sent'];

export function generateDemoData(now = new Date()): DemoData {
  const rng = mulberry32(42);
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];
  const cats = Object.keys(CATEGORIES);
  const products: any[] = [];
  for (let i = 0; i < 120; i++) {
    const category = cats[i % cats.length];
    const base = CATEGORIES[category][Math.floor(i / cats.length) % CATEGORIES[category].length];
    const price = round2(149 + rng() * 1850);
    const margin = 0.18 + rng() * 0.45; // some thin-margin products on purpose
    products.push({
      sku: `SKU-${String(i + 1).padStart(4, '0')}`, name: `${base} ${Math.floor(i / (cats.length * 8)) + 1}`.trim(),
      category, price, cost: round2(price * (1 - margin)),
      stock: Math.floor(rng() * 220), source: 'demo',
    });
  }
  const customers: any[] = [];
  for (let i = 0; i < 350; i++) {
    const name = `${pick(FIRST)} ${pick(LAST)}`;
    customers.push({
      name, email: `customer${i + 1}@example.in`, phone: `98${String(10000000 + Math.floor(rng() * 89999999))}`,
      city: pick(CITIES), segment: pick(['Regular', 'Regular', 'Premium', 'New', 'Wholesale']), source: 'demo',
    });
  }
  const orders: any[] = []; const orderItems: any[] = []; const returns: any[] = [];
  const start = now.getTime() - 364 * 86400000;
  for (let i = 0; i < 1400; i++) {
    // Trend: pow<1 biases toward recent days. Seasonality: festival months get larger baskets.
    const dayOffset = Math.floor(Math.pow(rng(), 0.82) * 365);
    const orderedAt = new Date(start + dayOffset * 86400000 + Math.floor(rng() * 12 + 8) * 3600000);
    const month = orderedAt.getUTCMonth();
    const seasonal = [10, 11, 0].includes(month) ? 1.35 : [5, 6].includes(month) ? 0.85 : 1;
    const customerIdx = Math.floor(Math.pow(rng(), 1.25) * customers.length); // repeat-buyer skew
    const customer = customers[customerIdx];
    const status = rng() < 0.94 ? 'completed' : rng() < 0.5 ? 'cancelled' : 'pending';
    const orderNumber = `ORD-${String(i + 1).padStart(5, '0')}`;
    const itemCount = Math.max(1, Math.min(4, Math.round((1 + rng() * 2.4) * seasonal)));
    const used = new Set<number>(); let gross = 0;
    const lines: any[] = [];
    for (let j = 0; j < itemCount; j++) {
      let pi = Math.floor(Math.pow(rng(), 1.15) * products.length);
      if (used.has(pi)) pi = (pi + 7) % products.length;
      used.add(pi);
      const p = products[pi]; const qty = 1 + Math.floor(rng() * 3);
      const lineTotal = round2(qty * p.price); gross = round2(gross + lineTotal);
      lines.push({ orderNumber, customerIdx, productIdx: pi, sku: p.sku, productName: p.name, category: p.category,
        quantity: qty, unitPrice: p.price, unitCost: p.cost, lineTotal, orderedAt, source: 'demo' });
    }
    const discount = round2(gross * (rng() < 0.45 ? rng() * 0.12 : 0));
    orders.push({ orderNumber, customerIdx, customerName: customer.name, channel: pick(CHANNELS),
      city: customer.city, status, discount, grossTotal: gross, total: round2(gross - discount),
      orderedAt, source: 'demo' });
    orderItems.push(...lines);
    if (status === 'completed' && rng() < 0.06) { // ~6% returns
      const line = lines[Math.floor(rng() * lines.length)];
      const qty = 1;
      returns.push({ orderNumber, productIdx: line.productIdx, sku: line.sku, quantity: qty,
        unitCost: line.unitCost, amount: round2(qty * line.unitPrice), reason: pick(REASONS),
        status: rng() < 0.92 ? 'completed' : 'pending',
        returnedAt: new Date(Math.min(now.getTime(), orderedAt.getTime() + (2 + Math.floor(rng() * 12)) * 86400000)),
        source: 'demo' });
    }
  }
  orders.sort((a, b) => a.orderedAt - b.orderedAt);
  const inventory = products.map((p, i) => ({ productIdx: i, sku: p.sku, stock: p.stock,
    reorderLevel: 10 + Math.floor(rng() * 20), warehouse: pick(['Main', 'North', 'South']), source: 'demo' }));
  const expenses: any[] = [];
  const expenseCats: [string, number][] = [['Rent', 25000], ['Salaries', 70000], ['Marketing', 20000],
    ['Logistics', 16000], ['Utilities', 6000], ['Software', 7000]];
  for (let m = 0; m < 12; m++) {
    const d = new Date(now.getUTCFullYear(), now.getUTCMonth() - m, 5);
    for (const [category, baseAmt] of expenseCats) {
      expenses.push({ category, amount: round2(baseAmt * (0.9 + rng() * 0.25) * (1 + (11 - m) * 0.004)),
        description: `${category} — monthly`, incurredAt: d, source: 'demo' });
    }
  }
  return { products, customers, orders, orderItems, inventory, returns, expenses };
}

/** Insert demo data into an org if it has no products yet. Returns counts inserted. */
export async function seedDemoIntoOrg(organizationId: string): Promise<Record<string, number>> {
  const existing = await Product.countDocuments({ organizationId });
  if (existing > 0) return { products: 0, customers: 0, orders: 0, orderItems: 0, inventory: 0, returns: 0, expenses: 0 };
  const data = generateDemoData();
  const tag = (rows: any[]) => rows.map((r) => ({ ...r, organizationId }));
  const products = await Product.insertMany(tag(data.products));
  const customers = await Customer.insertMany(tag(data.customers));
  const orders = await Order.insertMany(data.orders.map((o) => {
    const { customerIdx, ...rest } = o;
    return { ...rest, organizationId, customerId: customers[customerIdx]._id };
  }));
  const orderByNumber = new Map(orders.map((o: any) => [o.orderNumber, o._id]));
  const items = await OrderItem.insertMany(data.orderItems.map((it) => {
    const { orderNumber, customerIdx, productIdx, ...rest } = it;
    return { ...rest, organizationId, orderId: orderByNumber.get(orderNumber), productId: products[productIdx]._id };
  }));
  const inventory = await Inventory.insertMany(data.inventory.map((inv) => {
    const { productIdx, ...rest } = inv;
    return { ...rest, organizationId, productId: products[productIdx]._id };
  }));
  const returns = await Return.insertMany(data.returns.map((r) => {
    const { orderNumber, productIdx, ...rest } = r;
    return { ...rest, organizationId, orderId: orderByNumber.get(orderNumber), productId: products[productIdx]._id };
  }));
  const expenses = await Expense.insertMany(tag(data.expenses));
  return { products: products.length, customers: customers.length, orders: orders.length,
    orderItems: items.length, inventory: inventory.length, returns: returns.length, expenses: expenses.length };
}
