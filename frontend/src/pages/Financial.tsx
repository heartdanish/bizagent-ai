import { useQuery } from '@tanstack/react-query';
import { api, rangeParams } from '../lib/api';
import { useRange } from '../hooks/useRange';
import { inr, num, pct } from '../lib/format';
import { PageHeader, Section, Kpi, QueryState, DateRangePicker, DataTable } from '../components/common';
import { TrendChart, BarsChart } from '../components/charts/Charts';
import { Alert } from '../components/ui/alert';

export default function Financial() {
  const [range, setRange] = useRange();
  const q = useQuery({ queryKey: ['financial', range], queryFn: () => api<any>('/analytics/financial', { params: rangeParams(range) }) });
  const d = q.data; const rev = d?.revenue || {}; const exp = d?.expenses || {};
  const pnl: [string, unknown, boolean?][] = d ? [
    ['Gross revenue', rev.gross], ['Less: discounts', rev.discounts ? -Math.abs(rev.discounts) : 0],
    ['Less: returns value', rev.returns ? -Math.abs(rev.returns) : 0], ['Net revenue', rev.net, true],
    ['Less: cost of goods sold', d.cogs ? -Math.abs(d.cogs) : 0], ['Gross profit', d.grossProfit, true],
    ['Less: operating expenses', exp.total ? -Math.abs(exp.total) : 0], ['Net profit', d.netProfit, true],
  ] : [];
  return (
    <div>
      <PageHeader title="Financial Intelligence" sub="Profit and loss built from completed orders, completed returns and recorded expenses — no double-counting."
        actions={<DateRangePicker value={range} onChange={setRange} />} />
      <QueryState isLoading={q.isLoading} error={q.error} refetch={q.refetch}>
        {d && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Kpi label="Net revenue" value={inr(rev.net)} hint={`Gross ${inr(rev.gross)}`} />
              <Kpi label="Gross profit" value={inr(d.grossProfit)} hint={`Gross margin ${pct(d.grossMarginPct)}`} />
              <Kpi label="Operating expenses" value={inr(exp.total)} />
              <Kpi label="Net profit" value={d.netProfit === null || d.netProfit === undefined ? '—' : inr(d.netProfit)}
                hint={d.netProfit === null || d.netProfit === undefined ? 'Needs expense records' : `Net margin ${pct(d.netMarginPct)}`} />
            </div>
            {(d.netProfit === null || d.netProfit === undefined) && (
              <Alert tone="warning" title="Net profit cannot be calculated yet">
                No expense records exist in this period, so net profit is shown as unavailable rather than guessed. Import expenses from the Data Workspace.
              </Alert>
            )}
            <div className="grid lg:grid-cols-3 gap-4">
              <Section title="Profit & loss statement">
                <dl>
                  {pnl.map(([label, value, strong]) => (
                    <div key={label} className={`flex justify-between py-2 ${strong ? 'border-t font-semibold' : 'border-b border-dashed'}`}>
                      <dt className="text-sm">{label}</dt>
                      <dd className={`text-sm tabular-nums ${Number(value) < 0 ? 'text-[#B42318]' : ''}`}>{value === null || value === undefined ? '—' : inr(value)}</dd>
                    </div>
                  ))}
                </dl>
                <p className="text-[12px] text-[#66706A] mt-3">Definitions: net revenue = gross − discounts − completed returns. COGS is net of returned stock value.</p>
              </Section>
              <Section title="Revenue, gross profit and expenses" className="lg:col-span-2">
                <TrendChart data={d.trend || []} series={[
                  { key: 'revenue', label: 'Revenue' }, { key: 'grossProfit', label: 'Gross profit', color: '#334155' },
                  { key: 'expenses', label: 'Expenses', color: '#B45309' },
                ]} />
              </Section>
            </div>
            <div className="grid lg:grid-cols-2 gap-4">
              <Section title="Expenses by category">
                <BarsChart data={exp.byCategory || []} xKey="category" series={[{ key: 'amount', label: 'Amount' }]} horizontal />
              </Section>
              <Section title="Expense breakdown">
                <DataTable rows={exp.byCategory || []} searchKeys={['category']} searchPlaceholder="Search category…" emptyTitle="No expenses in this period" columns={[
                  { key: 'category', label: 'Category' },
                  { key: 'amount', label: 'Amount', align: 'right', render: (r) => inr(r.amount) },
                  { key: 'share', label: 'Share', align: 'right', sortable: false, render: (r) => pct(exp.total ? (Number(r.amount) / Number(exp.total)) * 100 : null) },
                ]} />
              </Section>
            </div>
            {d.comparison?.current && (
              <Section title="Period comparison">
                <DataTable rows={Object.keys(d.comparison.current).map((k) => ({ metric: k, current: d.comparison.current[k], previous: d.comparison.previous?.[k], delta: d.comparison.deltaPct?.[k] }))}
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
