import { describe, it, expect } from 'vitest';
import { generateDemoData } from '../src/services/seed';
import { computeFinance } from '../src/services/finance';

describe('demo seed + finance reconciliation', () => {
  const data = generateDemoData(new Date('2026-12-29T00:00:00Z'));
  it('generates the contracted volumes, labelled demo', () => {
    expect(data.products).toHaveLength(120);
    expect(data.customers).toHaveLength(350);
    expect(data.orders).toHaveLength(1400);
    expect(data.inventory).toHaveLength(120);
    expect(data.expenses).toHaveLength(72);
    expect(data.returns.length).toBeGreaterThan(40);
    expect(data.returns.length).toBeLessThan(140);
    for (const rows of [data.products, data.customers, data.orders, data.orderItems, data.returns, data.expenses]) {
      expect(rows.every((r: any) => r.source === 'demo')).toBe(true);
    }
  });
  it('is deterministic for the same anchor date', () => {
    const again = generateDemoData(new Date('2026-12-29T00:00:00Z'));
    expect(again.orders.map((o: any) => o.total)).toEqual(data.orders.map((o: any) => o.total));
  });
  it('order totals are internally consistent (gross - discount = total)', () => {
    for (const o of data.orders) {
      expect(Math.abs(o.grossTotal - o.discount - o.total)).toBeLessThan(0.011);
    }
    const itemGrossByOrder = new Map<string, number>();
    for (const it of data.orderItems) itemGrossByOrder.set(it.orderNumber, (itemGrossByOrder.get(it.orderNumber) || 0) + it.lineTotal);
    for (const o of data.orders) expect(Math.abs(itemGrossByOrder.get(o.orderNumber)! - o.grossTotal)).toBeLessThan(0.011);
  });
  it('finance totals reconcile with independent recomputation', () => {
    const statusByOrder = new Map(data.orders.map((o: any) => [o.orderNumber, o.status]));
    const items = data.orderItems.map((it: any) => ({ ...it, orderStatus: statusByOrder.get(it.orderNumber) }));
    const fin = computeFinance({ orders: data.orders, items, returns: data.returns, expenses: data.expenses });
    // Independent recomputation straight from the contract definitions
    const completed = data.orders.filter((o: any) => o.status === 'completed');
    const gross = items.filter((i: any) => i.orderStatus === 'completed').reduce((s: number, i: any) => s + i.lineTotal, 0);
    const discounts = completed.reduce((s: number, o: any) => s + o.discount, 0);
    const completedReturns = data.returns.filter((r: any) => r.status === 'completed');
    const returnsValue = completedReturns.reduce((s: number, r: any) => s + r.amount, 0);
    const net = gross - discounts - returnsValue;
    const cogs = items.filter((i: any) => i.orderStatus === 'completed')
      .reduce((s: number, i: any) => s + i.quantity * i.unitCost, 0)
      - completedReturns.reduce((s: number, r: any) => s + r.quantity * r.unitCost, 0);
    const expenses = data.expenses.reduce((s: number, e: any) => s + e.amount, 0);
    expect(fin.grossRevenue).toBeCloseTo(gross, 2);
    expect(fin.discounts).toBeCloseTo(discounts, 2);
    expect(fin.returnsValue).toBeCloseTo(returnsValue, 2);
    expect(fin.netRevenue).toBeCloseTo(net, 2);
    expect(fin.cogs).toBeCloseTo(cogs, 2);
    expect(fin.grossProfit).toBeCloseTo(net - cogs, 2);
    expect(fin.expensesTotal).toBeCloseTo(expenses, 2);
    expect(fin.netProfit).toBeCloseTo(net - cogs - expenses, 2);
    expect(fin.completedOrders).toBe(completed.length);
    // eslint-disable-next-line no-console
    console.log('RECONCILED_TOTALS', JSON.stringify(fin));
  });
  it('net profit is null when there are no expenses', () => {
    const fin = computeFinance({ orders: data.orders, items: [], returns: [], expenses: [] });
    expect(fin.netProfit).toBeNull();
    expect(fin.netProfitNote).toMatch(/no expense/i);
  });
});
