import { useQuery } from '@tanstack/react-query';
import { api, rangeParams } from '../lib/api';
import { useRange } from '../hooks/useRange';
import { inr, num, pct } from '../lib/format';
import { PageHeader, Section, Kpi, QueryState, DateRangePicker, DataTable } from '../components/common';
import { TrendChart, BarsChart, DonutChart } from '../components/charts/Charts';

export default function Sales() {
  const [range, setRange] = useRange();
  const q = useQuery({ queryKey: ['sales', range], queryFn: () => api<any>('/analytics/sales', { params: rangeParams(range) }) });
  const d = q.data; const t = d?.totals || {}; const cmp = d?.comparison || {};
  return (
    <div>
      <PageHeader title="Sales Intelligence" sub="Revenue, orders and returns across time, category, channel and city."
        actions={<DateRangePicker value={range} onChange={setRange} />} />
      <QueryState isLoading={q.isLoading} error={q.error} refetch={q.refetch}>
        {d && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Kpi label="Net revenue" value={inr(t.netRevenue ?? t.revenue)} delta={cmp.deltaPct?.netRevenue ?? cmp.deltaPct?.revenue} />
              <Kpi label="Orders" value={num(t.orders ?? t.totalOrders)} delta={cmp.deltaPct?.orders} />
              <Kpi label="Average order value" value={inr(t.aov)} delta={cmp.deltaPct?.aov} />
              <Kpi label="Returns" value={`${num(d.returns?.count)} · ${inr(d.returns?.amount)}`} hint={`Return rate ${pct(d.returns?.rate)}`} />
            </div>
            <Section title="Daily revenue"><TrendChart data={d.daily || []} series={[{ key: 'revenue', label: 'Revenue' }]} /></Section>
            <div className="grid lg:grid-cols-2 gap-4">
              <Section title="Weekly revenue"><BarsChart data={(d.weekly || []).map((w: any) => ({ ...w, label: w.week || w.date || w.label }))} xKey="label" series={[{ key: 'revenue', label: 'Revenue' }]} /></Section>
              <Section title="Monthly revenue"><BarsChart data={(d.monthly || []).map((m: any) => ({ ...m, label: m.month || m.date || m.label }))} xKey="label" series={[{ key: 'revenue', label: 'Revenue' }]} /></Section>
              <Section title="Revenue by category"><DonutChart data={d.byCategory || []} nameKey="category" valueKey="revenue" /></Section>
              <Section title="Revenue by channel"><BarsChart data={d.byChannel || []} xKey="channel" series={[{ key: 'revenue', label: 'Revenue' }]} horizontal /></Section>
            </div>
            <div className="grid lg:grid-cols-2 gap-4">
              <Section title="Top cities">
                <DataTable rows={d.byCity || []} searchKeys={['city']} searchPlaceholder="Search city…" emptyTitle="No city data" columns={[
                  { key: 'city', label: 'City' },
                  { key: 'orders', label: 'Orders', align: 'right', render: (r) => num(r.orders) },
                  { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => inr(r.revenue) },
                ]} />
              </Section>
              <Section title="Returns by reason">
                <DataTable rows={d.returns?.byReason || []} emptyTitle="No returns in this period" columns={[
                  { key: 'reason', label: 'Reason' },
                  { key: 'count', label: 'Count', align: 'right', render: (r) => num(r.count) },
                  { key: 'amount', label: 'Amount', align: 'right', render: (r) => inr(r.amount) },
                ]} />
              </Section>
            </div>
            {cmp.current && (
              <Section title="Period comparison" sub="Current period against the immediately preceding period of the same length.">
                <DataTable rows={Object.keys(cmp.current).map((k) => ({ metric: k, current: cmp.current[k], previous: cmp.previous?.[k], delta: cmp.deltaPct?.[k] }))}
                  columns={[
                    { key: 'metric', label: 'Metric', render: (r) => String(r.metric).replace(/([A-Z])/g, ' $1') },
                    { key: 'current', label: 'Current', align: 'right', render: (r) => num(r.current) },
                    { key: 'previous', label: 'Previous', align: 'right', render: (r) => num(r.previous) },
                    { key: 'delta', label: 'Change', align: 'right', render: (r) => pct(r.delta) },
                  ]} />
              </Section>
            )}
          </div>
        )}
      </QueryState>
    </div>
  );
}
