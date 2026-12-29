import { useQuery } from '@tanstack/react-query';
import { api, rangeParams } from '../lib/api';
import { useRange } from '../hooks/useRange';
import { inr, num, pct, titleCase } from '../lib/format';
import { PageHeader, Section, Kpi, QueryState, DateRangePicker, DataTable } from '../components/common';
import { BarsChart, DonutChart } from '../components/charts/Charts';
import { Badge } from '../components/ui/badge';

const riskTone = (v: unknown) => { const n = Number(v); return n >= 70 ? 'red' as const : n >= 40 ? 'amber' as const : 'green' as const; };

export default function Customers() {
  const [range, setRange] = useRange();
  const q = useQuery({ queryKey: ['customers', range], queryFn: () => api<any>('/analytics/customers', { params: rangeParams(range) }) });
  const d = q.data; const s = d?.summary || {};
  return (
    <div>
      <PageHeader title="Customer Intelligence" sub="RFM segmentation, repeat behaviour and churn risk from purchase history."
        actions={<DateRangePicker value={range} onChange={setRange} />} />
      <QueryState isLoading={q.isLoading} error={q.error} refetch={q.refetch} empty={!!d && !s.total}>
        {d && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Kpi label="Total customers" value={num(s.total)} />
              <Kpi label="Repeat customers" value={num(s.repeatCustomers)} hint={`Repeat rate ${pct(s.repeatRate)}`} />
              <Kpi label="Avg. purchase frequency" value={s.avgFrequency === undefined ? '—' : Number(s.avgFrequency).toFixed(2)} hint="Orders per customer" />
              <Kpi label="Avg. lifetime value" value={inr(s.avgLifetimeValue)} />
            </div>
            <div className="grid lg:grid-cols-2 gap-4">
              <Section title="Revenue by segment"><DonutChart data={(d.segments || []).map((x: any) => ({ ...x, segment: titleCase(String(x.segment)) }))} nameKey="segment" valueKey="revenue" /></Section>
              <Section title="Retention by month" sub="Active vs repeat customers">
                <BarsChart data={d.retention || []} xKey="month" moneyAxis={false} series={[
                  { key: 'activeCustomers', label: 'Active' }, { key: 'repeatCustomers', label: 'Repeat', color: '#334155' },
                ]} />
              </Section>
            </div>
            <Section title="Segments">
              <DataTable rows={d.segments || []} emptyTitle="No segments yet" columns={[
                { key: 'segment', label: 'Segment', render: (r) => titleCase(String(r.segment)) },
                { key: 'count', label: 'Customers', align: 'right', render: (r) => num(r.count) },
                { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => inr(r.revenue) },
              ]} />
            </Section>
            <div className="grid lg:grid-cols-3 gap-4">
              <Section title="Highest churn risk" sub="Act on these customers first">
                <DataTable rows={d.churnRisk || []} emptyTitle="No churn risk flagged" columns={[
                  { key: 'name', label: 'Customer' },
                  { key: 'churnRisk', label: 'Risk', align: 'right', render: (r) => <Badge tone={riskTone(r.churnRisk)}>{pct(r.churnRisk, 0)}</Badge> },
                  { key: 'monetary', label: 'Lifetime spend', align: 'right', render: (r) => inr(r.monetary) },
                ]} />
              </Section>
              <Section title="RFM scores" className="lg:col-span-2" sub="Recency, frequency and monetary value per customer">
                <DataTable rows={d.rfm || []} searchKeys={['name', 'segment']} searchPlaceholder="Search customer or segment…" emptyTitle="No RFM data" columns={[
                  { key: 'name', label: 'Customer' },
                  { key: 'recencyDays', label: 'Recency (days)', align: 'right', render: (r) => num(r.recencyDays) },
                  { key: 'frequency', label: 'Orders', align: 'right', render: (r) => num(r.frequency) },
                  { key: 'monetary', label: 'Spend', align: 'right', render: (r) => inr(r.monetary) },
                  { key: 'rScore', label: 'R / F / M', align: 'right', render: (r) => `${r.rScore ?? '—'} / ${r.fScore ?? '—'} / ${r.mScore ?? '—'}` },
                  { key: 'segment', label: 'Segment', render: (r) => <Badge tone="teal">{titleCase(String(r.segment || '—'))}</Badge> },
                  { key: 'churnRisk', label: 'Churn risk', align: 'right', render: (r) => <Badge tone={riskTone(r.churnRisk)}>{pct(r.churnRisk, 0)}</Badge> },
                ]} />
              </Section>
            </div>
          </div>
        )}
      </QueryState>
    </div>
  );
}
