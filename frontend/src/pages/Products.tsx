import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, rangeParams } from '../lib/api';
import { useRange } from '../hooks/useRange';
import { inr, num, pct, titleCase } from '../lib/format';
import { PageHeader, Section, Kpi, QueryState, DateRangePicker, DataTable } from '../components/common';
import { Badge, statusTone } from '../components/ui/badge';
import { Tabs } from '../components/ui/tabs';
import { Select } from '../components/ui/select';
import type { AnyRow } from '../lib/types';

const cols = [
  { key: 'name', label: 'Product', render: (r: AnyRow) => <div><p className="font-medium">{r.name}</p><p className="text-[12px] text-[#66706A] font-mono">{r.sku}</p></div> },
  { key: 'category', label: 'Category' },
  { key: 'price', label: 'Price', align: 'right' as const, render: (r: AnyRow) => inr(r.price) },
  { key: 'cost', label: 'Cost', align: 'right' as const, render: (r: AnyRow) => inr(r.cost) },
  { key: 'stock', label: 'Stock', align: 'right' as const, render: (r: AnyRow) => num(r.stock) },
  { key: 'unitsSold', label: 'Units sold', align: 'right' as const, render: (r: AnyRow) => num(r.unitsSold) },
  { key: 'revenue', label: 'Revenue', align: 'right' as const, render: (r: AnyRow) => inr(r.revenue) },
  { key: 'profit', label: 'Profit', align: 'right' as const, render: (r: AnyRow) => <span className={Number(r.profit) < 0 ? 'text-[#B42318] font-medium' : ''}>{inr(r.profit)}</span> },
  { key: 'returnRate', label: 'Return rate', align: 'right' as const, render: (r: AnyRow) => pct(r.returnRate) },
  { key: 'status', label: 'Status', render: (r: AnyRow) => <Badge tone={statusTone(r.status)}>{titleCase(String(r.status || '—'))}</Badge> },
];

export default function Products() {
  const [range, setRange] = useRange();
  const [tab, setTab] = useState('all'); const [category, setCategory] = useState('');
  const q = useQuery({ queryKey: ['products', range], queryFn: () => api<any>('/analytics/products', { params: rangeParams(range) }) });
  const d = q.data; const s = d?.summary || {};
  const all: AnyRow[] = d?.products || [];
  const categories = [...new Set(all.map((p) => p.category).filter(Boolean))];
  const tabRows: Record<string, AnyRow[]> = {
    all, bestSellers: s.bestSellers || [], slowMoving: s.slowMoving || [],
    lossMaking: s.lossMaking || [], highReturns: s.highReturns || [], attention: s.attention || [],
  };
  const rows = (tabRows[tab] || []).filter((p) => !category || p.category === category);
  return (
    <div>
      <PageHeader title="Product Intelligence" sub="Which products earn, which sit, and which lose money — from order and return records."
        actions={<DateRangePicker value={range} onChange={setRange} />} />
      <QueryState isLoading={q.isLoading} error={q.error} refetch={q.refetch} empty={!!d && all.length === 0}>
        {d && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Kpi label="Products tracked" value={num(all.length)} hint={`${num(categories.length)} categories`} />
              <Kpi label="Loss-making" value={num((s.lossMaking || []).length)} hint="Negative profit in period" />
              <Kpi label="Slow-moving" value={num((s.slowMoving || []).length)} hint="Low units sold vs stock" />
              <Kpi label="High returns" value={num((s.highReturns || []).length)} hint="Above-average return rate" />
            </div>
            <Section>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <Tabs value={tab} onChange={setTab} tabs={[
                  { value: 'all', label: 'All products' }, { value: 'bestSellers', label: 'Best sellers' },
                  { value: 'slowMoving', label: 'Slow-moving' }, { value: 'lossMaking', label: 'Loss-making' },
                  { value: 'highReturns', label: 'High returns' }, { value: 'attention', label: 'Needs attention' },
                ]} />
                <Select aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="">All categories</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
              </div>
              <DataTable rows={rows} columns={cols} searchKeys={['name', 'sku', 'category']} searchPlaceholder="Search product or SKU…" emptyTitle="No products in this view" />
            </Section>
          </div>
        )}
      </QueryState>
    </div>
  );
}
