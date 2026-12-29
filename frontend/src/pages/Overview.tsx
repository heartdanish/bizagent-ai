import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, rangeParams } from '../lib/api';
import { useRange } from '../hooks/useRange';
import { inr, num, pct, dateFmt, titleCase } from '../lib/format';
import { PageHeader, Section, Kpi, QueryState, DateRangePicker, DemoBadge, DataTable } from '../components/common';
import { TrendChart, DonutChart } from '../components/charts/Charts';
import { Badge, statusTone } from '../components/ui/badge';
import { Alert } from '../components/ui/alert';

export default function Overview() {
  const [range, setRange] = useRange();
  const q = useQuery({ queryKey: ['overview', range], queryFn: () => api<any>('/analytics/overview', { params: rangeParams(range) }) });
  const d = q.data; const k = d?.kpis || {}; const deltas = d?.deltasPct || {};
  const isDemo = d?.dataSource && (d.dataSource.demoRecords > 0);
  return (
    <div>
      <PageHeader title="Overview" sub="Organisation health at a glance. Every figure is calculated from your stored records."
        actions={<>{isDemo && <DemoBadge label={d.dataSource.label || 'Demonstration data'} />}<DateRangePicker value={range} onChange={setRange} /></>} />
      <QueryState isLoading={q.isLoading} error={q.error} refetch={q.refetch}>
        {d && (
          <div className="space-y-4">
            {isDemo && <Alert tone="warning" title="Demonstration data">
              {num(d.dataSource.demoRecords)} demo records{d.dataSource.importedRecords ? ` and ${num(d.dataSource.importedRecords)} imported records` : ''} are behind these figures. Import your own data in the <Link className="underline font-medium" to="/data">Data Workspace</Link> to replace them.
            </Alert>}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Kpi label="Net revenue" value={inr(k.netRevenue)} delta={deltas.netRevenue} />
              <Kpi label="Gross revenue" value={inr(k.grossRevenue)} delta={deltas.grossRevenue} />
              <Kpi label="Completed orders" value={num(k.totalOrders)} delta={deltas.totalOrders} />
              <Kpi label="Average order value" value={inr(k.aov)} delta={deltas.aov} />
              <Kpi label="Gross profit" value={inr(k.grossProfit)} delta={deltas.grossProfit} hint={`Margin ${pct(k.grossMarginPct)}`} />
              <Kpi label="Net profit" value={k.netProfit === null || k.netProfit === undefined ? '—' : inr(k.netProfit)}
                hint={k.netProfit === null || k.netProfit === undefined ? 'Add expense records to calculate net profit' : undefined} delta={deltas.netProfit} />
              <Kpi label="Customers" value={num(k.totalCustomers)} hint={`${num(k.totalProducts)} products`} />
              <Kpi label="Return rate" value={pct(k.returnRate)} hint={`${num(k.lowStockCount)} low-stock · ${num(k.inventoryUnits)} units in stock`} />
            </div>
            <div className="grid lg:grid-cols-3 gap-4">
              <Section title="Revenue trend" className="lg:col-span-2">
                <TrendChart data={d.revenueTrend || []} series={[{ key: 'revenue', label: 'Revenue' }]} />
              </Section>
              <Section title="Business health">
                <p className="text-3xl font-semibold">{d.health?.score ?? '—'}<span className="text-sm text-[#66706A]"> / 100</span></p>
                <p className="text-sm text-[#66706A] mt-1">{d.health?.summary}</p>
                <ul className="mt-3 space-y-2">
                  {(d.health?.factors || []).map((f: any, i: number) => (
                    <li key={i} className="flex items-start justify-between gap-2 border-t pt-2">
                      <div><p className="text-sm font-medium">{f.label}</p><p className="text-[12px] text-[#66706A]">{f.detail}</p></div>
                      <Badge tone={statusTone(f.status)}>{titleCase(String(f.status || ''))}</Badge>
                    </li>
                  ))}
                </ul>
              </Section>
            </div>
            <div className="grid lg:grid-cols-3 gap-4">
              <Section title="Sales by category"><DonutChart data={d.salesByCategory || []} nameKey="category" valueKey="revenue" /></Section>
              <Section title="Top products" className="lg:col-span-2">
                <DataTable rows={d.topProducts || []} emptyTitle="No product sales in this period" columns={[
                  { key: 'name', label: 'Product' }, { key: 'category', label: 'Category' },
                  { key: 'unitsSold', label: 'Units', align: 'right', render: (r) => num(r.unitsSold) },
                  { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => inr(r.revenue) },
                  { key: 'profit', label: 'Profit', align: 'right', render: (r) => inr(r.profit) },
                ]} />
              </Section>
            </div>
            <div className="grid lg:grid-cols-2 gap-4">
              <Section title="Recent orders">
                <DataTable rows={d.recentOrders || []} emptyTitle="No recent orders" columns={[
                  { key: 'id', label: 'Order', render: (r) => <span className="font-mono text-[12px]">{String(r.orderNumber || r.id || '').slice(0, 14)}</span> },
                  { key: 'customerName', label: 'Customer', render: (r) => r.customerName || r.customer || '—' },
                  { key: 'createdAt', label: 'Date', render: (r) => dateFmt(r.createdAt || r.date) },
                  { key: 'total', label: 'Total', align: 'right', render: (r) => inr(r.total ?? r.amount ?? r.revenue) },
                  { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{titleCase(String(r.status || '—'))}</Badge> },
                ]} />
              </Section>
              <Section title="Needs attention" actions={<Link to="/alerts" className="text-[13px] text-[#0F766E] font-medium">All alerts</Link>}>
                {(d.alerts || []).length === 0 ? <p className="text-sm text-[#66706A]">No active alerts. Thresholds can be tuned on the Alerts page.</p> : (
                  <ul className="space-y-2">{(d.alerts || []).slice(0, 6).map((a: any, i: number) => (
                    <li key={a.id || i} className="border rounded-md px-3 py-2 flex items-start justify-between gap-2">
                      <div><p className="text-sm font-medium">{a.title || a.type}</p><p className="text-[12px] text-[#66706A]">{a.message || a.detail}</p></div>
                      <Badge tone={statusTone(a.severity || a.status)}>{titleCase(String(a.severity || a.status || ''))}</Badge>
                    </li>))}
                  </ul>
                )}
                {(d.lowProducts || []).length > 0 && (
                  <div className="mt-4"><p className="text-sm font-medium mb-2">Lowest performers</p>
                    <DataTable rows={d.lowProducts} columns={[
                      { key: 'name', label: 'Product' },
                      { key: 'unitsSold', label: 'Units', align: 'right', render: (r) => num(r.unitsSold) },
                      { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => inr(r.revenue) },
                    ]} />
                  </div>
                )}
              </Section>
            </div>
          </div>
        )}
      </QueryState>
    </div>
  );
}
