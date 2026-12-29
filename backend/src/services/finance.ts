import { round2 } from '../utils/helpers';
/**
 * Single source of truth for finance definitions (API_CONTRACT.md):
 * gross = Σ lineTotal (completed orders); discounts = Σ order.discount (completed);
 * returns = Σ returns.amount (completed); net = gross − discounts − returns;
 * COGS = Σ qty×unitCost (completed) − Σ returned qty×unitCost (completed returns);
 * grossProfit = net − COGS; netProfit = grossProfit − expenses ONLY if expenses exist, else null.
 */
export interface FinanceOrder { id?: string; _id?: unknown; status: string; discount?: number }
export interface FinanceItem { orderId?: unknown; orderStatus?: string; quantity: number; unitCost: number; lineTotal: number }
export interface FinanceReturn { status: string; amount: number; quantity?: number; unitCost?: number }
export interface FinanceExpense { amount: number }
export interface FinanceResult {
  grossRevenue: number; discounts: number; returnsValue: number; netRevenue: number;
  cogs: number; grossProfit: number; grossMarginPct: number | null;
  expensesTotal: number; hasExpenses: boolean; netProfit: number | null; netMarginPct: number | null;
  netProfitNote: string | null; completedOrders: number; completedReturns: number;
  aov: number; returnRate: number;
}
export function computeFinance(input: {
  orders: FinanceOrder[]; items: FinanceItem[]; returns: FinanceReturn[]; expenses: FinanceExpense[];
}): FinanceResult {
  const completedIds = new Set(input.orders.filter((o) => o.status === 'completed')
    .map((o) => String(o.id ?? o._id)));
  const completedOrders = input.orders.filter((o) => o.status === 'completed');
  const items = input.items.filter((i) =>
    i.orderStatus ? i.orderStatus === 'completed' : completedIds.has(String(i.orderId)));
  const completedReturns = input.returns.filter((r) => r.status === 'completed');
  const grossRevenue = round2(items.reduce((s, i) => s + i.lineTotal, 0));
  const discounts = round2(completedOrders.reduce((s, o) => s + (o.discount || 0), 0));
  const returnsValue = round2(completedReturns.reduce((s, r) => s + r.amount, 0));
  const netRevenue = round2(grossRevenue - discounts - returnsValue);
  const cogs = round2(items.reduce((s, i) => s + i.quantity * i.unitCost, 0)
    - completedReturns.reduce((s, r) => s + (r.quantity || 0) * (r.unitCost || 0), 0));
  const grossProfit = round2(netRevenue - cogs);
  const expensesTotal = round2(input.expenses.reduce((s, e) => s + e.amount, 0));
  const hasExpenses = input.expenses.length > 0;
  const netProfit = hasExpenses ? round2(grossProfit - expensesTotal) : null;
  return {
    grossRevenue, discounts, returnsValue, netRevenue, cogs, grossProfit,
    grossMarginPct: netRevenue !== 0 ? round2((grossProfit / netRevenue) * 100) : null,
    expensesTotal, hasExpenses, netProfit,
    netMarginPct: netProfit !== null && netRevenue !== 0 ? round2((netProfit / netRevenue) * 100) : null,
    netProfitNote: hasExpenses ? null : 'Net profit unavailable: no expense records in this period.',
    completedOrders: completedOrders.length, completedReturns: completedReturns.length,
    aov: completedOrders.length ? round2(netRevenue / completedOrders.length) : 0,
    returnRate: completedOrders.length ? round2((completedReturns.length / completedOrders.length) * 100) : 0,
  };
}
