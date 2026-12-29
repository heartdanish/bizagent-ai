import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Inbox, RotateCcw, Search } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Badge } from './ui/badge';
import { Alert } from './ui/alert';
import { PageSkeleton } from './ui/skeleton';
import { Table, THead, Th, Td, Tr } from './ui/table';
import { pct } from '../lib/format';
import { presetRange, type Range } from '../hooks/useRange';
import type { AnyRow } from '../lib/types';

export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
      <div><h1 className="text-xl font-semibold tracking-tight">{title}</h1>{sub && <p className="text-sm text-[#66706A] mt-0.5 max-w-2xl">{sub}</p>}</div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
export function Section({ title, sub, children, actions, className = '' }: { title?: string; sub?: string; children: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <section className={`border rounded-md bg-white dark:bg-[#1B201F] ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
          <div>{title && <h2 className="text-sm font-semibold">{title}</h2>}{sub && <p className="text-[12px] text-[#66706A]">{sub}</p>}</div>
          {actions}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}
export function Kpi({ label, value, delta, hint }: { label: string; value: React.ReactNode; delta?: number | null; hint?: string }) {
  const up = delta !== null && delta !== undefined && Number(delta) >= 0;
  return (
    <div className="border rounded-md bg-white dark:bg-[#1B201F] px-3.5 py-3">
      <p className="text-[12px] text-[#66706A]">{label}</p>
      <p className="text-[22px] leading-7 font-semibold mt-0.5">{value}</p>
      {delta !== null && delta !== undefined && Number.isFinite(Number(delta))
        ? <p className={`text-[12px] flex items-center gap-0.5 ${up ? 'text-[#1D6B35]' : 'text-[#B42318]'}`}>{up ? <ArrowUp size={12} /> : <ArrowDown size={12} />}{pct(Math.abs(Number(delta)))} vs previous period</p>
        : hint ? <p className="text-[12px] text-[#66706A]">{hint}</p> : null}
    </div>
  );
}
export function DemoBadge({ label }: { label?: string }) {
  return <Badge tone="amber">{label || 'Demonstration data'}</Badge>;
}
export function QueryState({ isLoading, error, refetch, children, empty }: {
  isLoading: boolean; error: unknown; refetch?: () => void; children: React.ReactNode; empty?: boolean;
}) {
  if (isLoading) return <PageSkeleton />;
  if (error) return (
    <Alert tone="error" title="Could not load this data">
      <p>{error instanceof Error ? error.message : 'Something went wrong.'}</p>
      {refetch && <Button size="sm" variant="outline" className="mt-2" onClick={refetch}><RotateCcw size={13} /> Retry</Button>}
    </Alert>
  );
  if (empty) return <EmptyState />;
  return <>{children}</>;
}
export function EmptyState({ title = 'No data yet', sub = 'Import your business data from the Data Workspace, or explore the demo workspace from the login page.' }: { title?: string; sub?: string }) {
  return (
    <div className="border border-dashed rounded-md bg-white dark:bg-[#1B201F] px-4 py-10 text-center">
      <Inbox size={22} className="mx-auto text-[#8A948F]" />
      <p className="font-medium mt-2">{title}</p><p className="text-sm text-[#66706A] mt-1 max-w-md mx-auto">{sub}</p>
    </div>
  );
}
export function DateRangePicker({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  const presets: [string, number][] = [['7d', 7], ['30d', 30], ['90d', 90], ['12m', 365]];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {presets.map(([label, days]) => (
        <Button key={label} size="sm" variant="outline" onClick={() => onChange(presetRange(days))}>{label}</Button>
      ))}
      <Button size="sm" variant="ghost" onClick={() => onChange({ from: '', to: '' })}>All time</Button>
      <Input type="date" aria-label="From date" className="w-[150px]" value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value })} />
      <span className="text-[#66706A] text-sm">to</span>
      <Input type="date" aria-label="To date" className="w-[150px]" value={value.to} onChange={(e) => onChange({ ...value, to: e.target.value })} />
    </div>
  );
}

export interface Column<T extends AnyRow> { key: string; label: string; render?: (row: T) => React.ReactNode; align?: 'right'; sortable?: boolean }
export function DataTable<T extends AnyRow>({ rows, columns, searchKeys, searchPlaceholder = 'Search…', emptyTitle }: {
  rows: T[]; columns: Column<T>[]; searchKeys?: string[]; searchPlaceholder?: string; emptyTitle?: string;
}) {
  const [q, setQ] = useState(''); const [sortKey, setSortKey] = useState(''); const [dir, setDir] = useState<1 | -1>(-1);
  const filtered = useMemo(() => {
    let out = rows || [];
    if (q && searchKeys?.length) { const s = q.toLowerCase(); out = out.filter((r) => searchKeys.some((k) => String(r[k] ?? '').toLowerCase().includes(s))); }
    if (sortKey) out = [...out].sort((a, b) => {
      const x = a[sortKey]; const y = b[sortKey];
      const cmp = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''));
      return cmp * dir;
    });
    return out;
  }, [rows, q, searchKeys, sortKey, dir]);
  const toggle = (k: string) => { if (sortKey === k) setDir(dir === 1 ? -1 : 1); else { setSortKey(k); setDir(-1); } };
  return (
    <div>
      {searchKeys && (
        <div className="relative mb-3 max-w-xs">
          <Search size={15} className="absolute left-2.5 top-2.5 text-[#8A948F]" />
          <Input className="pl-8" placeholder={searchPlaceholder} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      )}
      {filtered.length === 0 ? <EmptyState title={emptyTitle || 'No records match'} sub="Try a different search, or import data from the Data Workspace." /> : (
        <Table>
          <THead>{columns.map((c) => (
            <Th key={c.key} className={c.align === 'right' ? 'text-right' : ''} onClick={c.sortable === false ? undefined : () => toggle(c.key)}>
              <span className="inline-flex items-center gap-1">{c.label}{c.sortable !== false && (sortKey === c.key ? (dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} />) : <ArrowUpDown size={11} className="opacity-40" />)}</span>
            </Th>))}
          </THead>
          <tbody>{filtered.map((r, i) => (
            <Tr key={String(r.id ?? r._id ?? i)}>{columns.map((c) => (
              <Td key={c.key} className={c.align === 'right' ? 'text-right tabular-nums' : ''}>{c.render ? c.render(r) : String(r[c.key] ?? '—')}</Td>))}
            </Tr>))}
          </tbody>
        </Table>
      )}
      <p className="text-[12px] text-[#66706A] mt-2">{filtered.length} record{filtered.length === 1 ? '' : 's'}</p>
    </div>
  );
}
