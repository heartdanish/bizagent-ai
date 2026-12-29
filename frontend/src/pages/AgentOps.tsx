import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { num, dateTimeFmt, titleCase } from '../lib/format';
import { PageHeader, Section, Kpi, QueryState, DataTable } from '../components/common';
import { Badge, statusTone } from '../components/ui/badge';
import { Select } from '../components/ui/select';
import { Dialog } from '../components/ui/dialog';
import type { AnyRow } from '../lib/types';

export default function AgentOps() {
  const runs = useQuery({ queryKey: ['agent-runs'], queryFn: () => api<any>('/agents/runs') });
  const agents = useQuery({ queryKey: ['agents'], queryFn: () => api<any>('/agents') });
  const [status, setStatus] = useState(''); const [selected, setSelected] = useState<AnyRow | null>(null);
  const all: AnyRow[] = runs.data?.runs || [];
  const rows = all.filter((r) => !status || String(r.status).toLowerCase() === status);
  const failed = all.filter((r) => String(r.status).toLowerCase() === 'failed').length;
  const avgMs = all.length ? Math.round(all.reduce((s, r) => s + Number(r.durationMs || 0), 0) / all.length) : 0;
  return (
    <div>
      <PageHeader title="Agent Operations" sub="Every agent run is recorded — what it was asked, what it produced, how long it took, and any error." />
      <div className="space-y-4">
        <Section title="The agent team">
          <QueryState isLoading={agents.isLoading} error={agents.error} refetch={agents.refetch}>
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
              {(agents.data?.agents || []).map((a: any) => (
                <div key={a.name} className="border rounded-md px-3.5 py-3">
                  <p className="text-sm font-semibold">{titleCase(String(a.name))}</p>
                  <p className="text-[13px] text-[#66706A] mt-0.5">{a.responsibility}</p>
                  <div className="flex flex-wrap gap-1 mt-2">{(a.tools || []).map((t: string) => <Badge key={t}>{t}</Badge>)}</div>
                </div>
              ))}
            </div>
            {(agents.data?.agents || []).length === 0 && <p className="text-sm text-[#66706A]">No agent catalogue returned by the backend.</p>}
          </QueryState>
        </Section>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Kpi label="Total runs" value={num(all.length)} />
          <Kpi label="Failed runs" value={num(failed)} />
          <Kpi label="Average duration" value={all.length ? `${num(avgMs)} ms` : '—'} />
          <Kpi label="Agents registered" value={num((agents.data?.agents || []).length)} />
        </div>
        <Section title="Run history" actions={
          <Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option><option value="completed">Completed</option>
            <option value="success">Success</option><option value="failed">Failed</option><option value="running">Running</option>
          </Select>}>
          <QueryState isLoading={runs.isLoading} error={runs.error} refetch={runs.refetch}>
            <DataTable rows={rows} searchKeys={['agent', 'task', 'status']} searchPlaceholder="Search agent or task…" emptyTitle="No agent runs yet — ask the Assistant a question" columns={[
              { key: 'agent', label: 'Agent', render: (r) => titleCase(String(r.agent || '—')) },
              { key: 'task', label: 'Task', render: (r) => <span className="line-clamp-2">{r.task}</span> },
              { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{titleCase(String(r.status || '—'))}</Badge> },
              { key: 'durationMs', label: 'Duration', align: 'right', render: (r) => (r.durationMs === undefined || r.durationMs === null ? '—' : `${num(r.durationMs)} ms`) },
              { key: 'createdAt', label: 'Started', render: (r) => dateTimeFmt(r.createdAt) },
              { key: 'detail', label: '', sortable: false, render: (r) => (
                <button className="text-[13px] text-[#0F766E] font-medium" onClick={() => setSelected(r)}>Details</button>) },
            ]} />
          </QueryState>
        </Section>
      </div>
      <Dialog open={!!selected} onClose={() => setSelected(null)} title={selected ? `${titleCase(String(selected.agent))} run` : ''} wide>
        {selected && (
          <dl className="space-y-3 text-sm">
            {[['Task', selected.task], ['Status', titleCase(String(selected.status || '—'))],
              ['Duration', selected.durationMs ? `${num(selected.durationMs)} ms` : '—'],
              ['Started', dateTimeFmt(selected.createdAt)],
              ['Input summary', selected.inputSummary || '—'],
              ['Output summary', selected.outputSummary || '—'],
              ['Error', selected.error || 'None']].map(([k, v]) => (
              <div key={k} className="border-b pb-2"><dt className="text-[12px] uppercase tracking-wide text-[#66706A]">{k}</dt><dd className="mt-0.5 whitespace-pre-wrap">{String(v)}</dd></div>
            ))}
          </dl>
        )}
      </Dialog>
    </div>
  );
}
