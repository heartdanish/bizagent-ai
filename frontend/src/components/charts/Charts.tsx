import {
  ResponsiveContainer, LineChart, Line, AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts';
import { inrCompact, dateFmt } from '../../lib/format';
import { EmptyState } from '../common';
import type { AnyRow } from '../../lib/types';

export const PALETTE = ['#0F766E', '#334155', '#B45309', '#7C3AED', '#0369A1', '#BE123C', '#4D7C0F', '#A16207'];
const axis = { fontSize: 11, stroke: '#8A948F' };
const tip = { fontSize: 12, borderRadius: 6, border: '1px solid #E3E6E2' };
const money = (v: unknown) => inrCompact(v);
const shortDate = (v: unknown) => { const d = new Date(String(v)); return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }); };

export function TrendChart({ data, series, height = 260, moneyAxis = true }: {
  data: AnyRow[]; series: { key: string; label: string; color?: string }[]; height?: number; moneyAxis?: boolean;
}) {
  if (!data?.length) return <EmptyState title="No trend data" sub="No records fall in the selected period." />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 6, right: 8, left: 4, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E8EBE8" vertical={false} />
        <XAxis dataKey="date" tick={axis} tickFormatter={shortDate} minTickGap={28} />
        <YAxis tick={axis} tickFormatter={moneyAxis ? money : undefined} width={64} />
        <Tooltip contentStyle={tip} labelFormatter={(v) => dateFmt(v)} formatter={(v: any, name: any) => [moneyAxis ? inrCompact(v) : v, name]} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, i) => (
          <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color || PALETTE[i % PALETTE.length]}
            fill={s.color || PALETTE[i % PALETTE.length]} fillOpacity={0.1} strokeWidth={2} dot={false} />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}
export function BarsChart({ data, xKey, series, height = 260, moneyAxis = true, horizontal = false }: {
  data: AnyRow[]; xKey: string; series: { key: string; label: string; color?: string }[]; height?: number; moneyAxis?: boolean; horizontal?: boolean;
}) {
  if (!data?.length) return <EmptyState title="No data to chart" sub="No records fall in the selected period." />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 6, right: 8, left: 4, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E8EBE8" vertical={false} />
        {horizontal ? <><XAxis type="number" tick={axis} tickFormatter={moneyAxis ? money : undefined} /><YAxis type="category" dataKey={xKey} tick={axis} width={110} /></>
          : <><XAxis dataKey={xKey} tick={axis} minTickGap={16} /><YAxis tick={axis} tickFormatter={moneyAxis ? money : undefined} width={64} /></>}
        <Tooltip contentStyle={tip} formatter={(v: any, name: any) => [moneyAxis ? inrCompact(v) : v, name]} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color || PALETTE[i % PALETTE.length]} radius={[3, 3, 0, 0]} />)}
      </BarChart>
    </ResponsiveContainer>
  );
}
export function DonutChart({ data, nameKey, valueKey, height = 260 }: { data: AnyRow[]; nameKey: string; valueKey: string; height?: number }) {
  if (!data?.length) return <EmptyState title="No data to chart" sub="No records fall in the selected period." />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie data={data} dataKey={valueKey} nameKey={nameKey} innerRadius="55%" outerRadius="80%" paddingAngle={1}>
          {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
        </Pie>
        <Tooltip contentStyle={tip} formatter={(v: any, name: any) => [inrCompact(v), name]} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}
export function ForecastChart({ history, forecast, height = 300 }: {
  history: { date: string; revenue: number }[]; forecast: { date: string; predicted: number; lower: number; upper: number }[]; height?: number;
}) {
  const data = [
    ...(history || []).map((h) => ({ date: h.date, actual: h.revenue })),
    ...(forecast || []).map((f) => ({ date: f.date, predicted: f.predicted, lower: f.lower, upper: f.upper, band: [f.lower, f.upper] })),
  ];
  if (!data.length) return <EmptyState title="No forecast yet" sub="Run a forecast to see projected revenue with its confidence band." />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 6, right: 8, left: 4, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E8EBE8" vertical={false} />
        <XAxis dataKey="date" tick={axis} tickFormatter={shortDate} minTickGap={28} />
        <YAxis tick={axis} tickFormatter={money} width={64} />
        <Tooltip contentStyle={tip} labelFormatter={(v) => dateFmt(v)} formatter={(v: any, name: any) => [Array.isArray(v) ? `${inrCompact(v[0])} – ${inrCompact(v[1])}` : inrCompact(v), name]} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Line type="monotone" dataKey="actual" name="Actual revenue" stroke="#334155" strokeWidth={2} dot={false} connectNulls />
        <Line type="monotone" dataKey="predicted" name="Forecast" stroke="#0F766E" strokeWidth={2} strokeDasharray="5 3" dot={false} connectNulls />
        <Line type="monotone" dataKey="upper" name="Upper bound" stroke="#99C7C1" strokeWidth={1} dot={false} connectNulls />
        <Line type="monotone" dataKey="lower" name="Lower bound" stroke="#99C7C1" strokeWidth={1} dot={false} connectNulls />
      </LineChart>
    </ResponsiveContainer>
  );
}
/** Renders a chart object returned by the assistant: {type,title,data} with tolerant key detection. */
export function AssistantChart({ chart }: { chart: AnyRow }) {
  const data: AnyRow[] = Array.isArray(chart?.data) ? chart.data : [];
  if (!data.length) return null;
  const keys = Object.keys(data[0]);
  const labelKey = keys.find((k) => ['date', 'label', 'name', 'category', 'month'].includes(k)) || keys[0];
  const valueKeys = keys.filter((k) => k !== labelKey && data.some((r) => typeof r[k] === 'number'));
  if (!valueKeys.length) return null;
  const series = valueKeys.slice(0, 3).map((k) => ({ key: k, label: k }));
  return (
    <div className="border rounded-md p-3">
      {chart.title && <p className="text-sm font-medium mb-2">{String(chart.title)}</p>}
      {chart.type === 'pie' || chart.type === 'donut'
        ? <DonutChart data={data} nameKey={labelKey} valueKey={valueKeys[0]} height={220} />
        : chart.type === 'bar'
          ? <BarsChart data={data} xKey={labelKey} series={series} height={220} />
          : <TrendChart data={data.map((r) => ({ ...r, date: r[labelKey] }))} series={series} height={220} />}
    </div>
  );
}
