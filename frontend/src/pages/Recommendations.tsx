import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Sparkles, Check, X, Clock } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { pct, dateFmt, titleCase } from '../lib/format';
import { PageHeader, Section, QueryState, EmptyState } from '../components/common';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Alert } from '../components/ui/alert';
import { Select } from '../components/ui/select';

const priorityTone = (p: unknown) => { const v = String(p || '').toLowerCase(); return v === 'high' || v === 'critical' ? 'red' as const : v === 'medium' ? 'amber' as const : 'grey' as const; };

export default function Recommendations() {
  const { canWrite } = useAuth(); const qc = useQueryClient();
  const [status, setStatus] = useState(''); const [error, setError] = useState('');
  const q = useQuery({ queryKey: ['recommendations'], queryFn: () => api<any>('/recommendations') });
  const generate = useMutation({
    mutationFn: () => api<any>('/recommendations/generate', { method: 'POST', body: {} }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['recommendations'] }),
    onError: (e) => setError(e instanceof Error ? e.message : 'Could not generate recommendations.'),
  });
  const update = useMutation({
    mutationFn: ({ id, status: s }: { id: string; status: string }) => api(`/recommendations/${id}`, { method: 'PATCH', body: { status: s } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['recommendations'] }),
    onError: (e) => setError(e instanceof Error ? e.message : 'Update failed.'),
  });
  const all: any[] = q.data?.recommendations || (Array.isArray(q.data) ? q.data : []);
  const rows = all.filter((r) => !status || String(r.status).toLowerCase() === status);
  return (
    <div>
      <PageHeader title="Recommendations" sub="Evidence-based actions from the strategy agent. Each one shows the problem, the numbers behind it, and the expected impact."
        actions={<>
          <Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option><option value="open">Open</option><option value="accepted">Accepted</option>
            <option value="dismissed">Dismissed</option><option value="done">Done</option>
          </Select>
          <Button disabled={!canWrite || generate.isPending} onClick={() => { setError(''); generate.mutate(); }}>
            <Sparkles size={15} /> {generate.isPending ? 'Agents analysing…' : 'Generate recommendations'}
          </Button>
        </>} />
      {error && <Alert tone="error" className="mb-3">{error}</Alert>}
      {!canWrite && <Alert tone="warning" className="mb-3">Viewer role is read-only: generating and updating recommendations is disabled.</Alert>}
      <QueryState isLoading={q.isLoading} error={q.error} refetch={q.refetch}>
        {rows.length === 0 ? <EmptyState title="No recommendations yet" sub="Generate a set from your current data, or clear the status filter." /> : (
          <div className="space-y-3">
            {rows.map((r) => (
              <Section key={r.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="max-w-3xl">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="text-[15px] font-semibold">{r.title}</h2>
                      <Badge tone={priorityTone(r.priority)}>{titleCase(String(r.priority || 'medium'))} priority</Badge>
                      <Badge>{titleCase(String(r.status || 'open'))}</Badge>
                      {r.confidence !== undefined && r.confidence !== null && (
                        <Badge tone="teal">Confidence {pct(Number(r.confidence) <= 1 ? Number(r.confidence) * 100 : Number(r.confidence), 0)}</Badge>)}
                    </div>
                    {r.problem && <p className="text-sm mt-1.5"><span className="font-medium">Problem:</span> {r.problem}</p>}
                    {r.action && <p className="text-sm mt-1"><span className="font-medium">Action:</span> {r.action}</p>}
                    {r.expectedImpact && <p className="text-sm mt-1"><span className="font-medium">Expected impact:</span> {r.expectedImpact}</p>}
                    {r.evidence?.length > 0 && (
                      <ul className="list-disc pl-5 text-[13px] text-[#66706A] mt-2 space-y-0.5">
                        {r.evidence.map((e: string, i: number) => <li key={i}>{e}</li>)}
                      </ul>
                    )}
                    {r.metrics && Object.keys(r.metrics).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {Object.entries(r.metrics).map(([k, v]) => <Badge key={k}>{titleCase(k)}: {String(v)}</Badge>)}
                      </div>
                    )}
                    <p className="text-[12px] text-[#8A948F] mt-2">{dateFmt(r.createdAt)}</p>
                  </div>
                  {canWrite && (
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="secondary" disabled={update.isPending} onClick={() => update.mutate({ id: r.id, status: 'accepted' })}><Check size={13} /> Accept</Button>
                      <Button size="sm" variant="outline" disabled={update.isPending} onClick={() => update.mutate({ id: r.id, status: 'done' })}><Clock size={13} /> Mark done</Button>
                      <Button size="sm" variant="ghost" disabled={update.isPending} onClick={() => update.mutate({ id: r.id, status: 'dismissed' })}><X size={13} /> Dismiss</Button>
                    </div>
                  )}
                </div>
              </Section>
            ))}
          </div>
        )}
      </QueryState>
    </div>
  );
}
