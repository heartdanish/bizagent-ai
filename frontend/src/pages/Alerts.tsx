import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { RefreshCw, Check } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { dateTimeFmt, titleCase } from '../lib/format';
import { PageHeader, Section, QueryState, DataTable } from '../components/common';
import { Button } from '../components/ui/button';
import { Input, Label, FieldError } from '../components/ui/input';
import { Badge, statusTone } from '../components/ui/badge';
import { Alert } from '../components/ui/alert';
import { Select } from '../components/ui/select';

const schema = z.object({
  revenueDeclinePct: z.coerce.number().min(0).max(100),
  lowStockUnits: z.coerce.number().min(0),
  returnRatePct: z.coerce.number().min(0).max(100),
  churnRiskPct: z.coerce.number().min(0).max(100),
});
type Form = z.infer<typeof schema>;

export default function Alerts() {
  const { canWrite } = useAuth(); const qc = useQueryClient();
  const [status, setStatus] = useState(''); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const alerts = useQuery({ queryKey: ['alerts'], queryFn: () => api<any>('/alerts') });
  const thresholds = useQuery({ queryKey: ['alert-thresholds'], queryFn: () => api<any>('/alerts/thresholds') });
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });
  useEffect(() => {
    const t = thresholds.data?.thresholds || thresholds.data;
    if (t) reset({
      revenueDeclinePct: t.revenueDeclinePct ?? 10, lowStockUnits: t.lowStockUnits ?? 10,
      returnRatePct: t.returnRatePct ?? 10, churnRiskPct: t.churnRiskPct ?? 70,
    });
  }, [thresholds.data, reset]);

  const evaluate = useMutation({
    mutationFn: () => api<any>('/alerts/evaluate', { method: 'POST', body: {} }),
    onSuccess: () => { setNotice('Alerts re-evaluated against current data and thresholds.'); qc.invalidateQueries({ queryKey: ['alerts'] }); },
    onError: (e) => setError(e instanceof Error ? e.message : 'Evaluation failed.'),
  });
  const resolve = useMutation({
    mutationFn: (id: string) => api(`/alerts/${id}`, { method: 'PATCH', body: { status: 'resolved' } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['alerts'] }),
    onError: (e) => setError(e instanceof Error ? e.message : 'Could not resolve alert.'),
  });
  const saveThresholds = async (f: Form) => {
    setError(''); setNotice('');
    try {
      await api('/alerts/thresholds', { method: 'PUT', body: f });
      setNotice('Thresholds saved. Re-evaluate to apply them to current data.');
      qc.invalidateQueries({ queryKey: ['alert-thresholds'] });
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save thresholds.'); }
  };
  const all: any[] = alerts.data?.alerts || (Array.isArray(alerts.data) ? alerts.data : []);
  const rows = all.filter((a) => !status || String(a.status).toLowerCase() === status);
  const fields: [keyof Form, string, string][] = [
    ['revenueDeclinePct', 'Revenue decline alert (%)', 'Alert when revenue falls more than this vs the previous period.'],
    ['lowStockUnits', 'Low-stock threshold (units)', 'Alert when a product falls to or below this stock level.'],
    ['returnRatePct', 'Return rate alert (%)', 'Alert when completed returns exceed this share of orders.'],
    ['churnRiskPct', 'Churn risk alert (%)', 'Alert when a customer churn-risk score reaches this level.'],
  ];
  return (
    <div>
      <PageHeader title="Alerts" sub="Threshold-based warnings evaluated from your records — revenue drops, low stock, returns and churn risk."
        actions={<Button disabled={!canWrite || evaluate.isPending} onClick={() => { setError(''); evaluate.mutate(); }}>
          <RefreshCw size={15} /> {evaluate.isPending ? 'Evaluating…' : 'Re-evaluate alerts'}</Button>} />
      {error && <Alert tone="error" className="mb-3">{error}</Alert>}
      {notice && <Alert tone="success" className="mb-3">{notice}</Alert>}
      {!canWrite && <Alert tone="warning" className="mb-3">Viewer role is read-only: resolving alerts and changing thresholds is disabled.</Alert>}
      <div className="grid lg:grid-cols-3 gap-4">
        <Section title="Alert list" className="lg:col-span-2" actions={
          <Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option><option value="open">Open</option><option value="resolved">Resolved</option>
          </Select>}>
          <QueryState isLoading={alerts.isLoading} error={alerts.error} refetch={alerts.refetch}>
            <DataTable rows={rows} searchKeys={['title', 'type', 'message']} searchPlaceholder="Search alerts…" emptyTitle="No alerts — everything is within thresholds" columns={[
              { key: 'title', label: 'Alert', render: (r) => <div><p className="font-medium">{r.title || titleCase(String(r.type || 'Alert'))}</p><p className="text-[12px] text-[#66706A]">{r.message || r.detail}</p></div> },
              { key: 'severity', label: 'Severity', render: (r) => <Badge tone={statusTone(r.severity)}>{titleCase(String(r.severity || 'medium'))}</Badge> },
              { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{titleCase(String(r.status || 'open'))}</Badge> },
              { key: 'createdAt', label: 'Raised', render: (r) => dateTimeFmt(r.createdAt) },
              { key: 'actions', label: '', sortable: false, render: (r) => canWrite && String(r.status).toLowerCase() !== 'resolved' ? (
                <Button size="sm" variant="outline" disabled={resolve.isPending} onClick={() => resolve.mutate(String(r.id))}><Check size={13} /> Resolve</Button>) : null },
            ]} />
          </QueryState>
        </Section>
        <Section title="Thresholds" sub="When should BizAgent warn you?">
          <QueryState isLoading={thresholds.isLoading} error={thresholds.error} refetch={thresholds.refetch}>
            <form onSubmit={handleSubmit(saveThresholds)} className="space-y-3">
              {fields.map(([key, label, hint]) => (
                <div key={key}>
                  <Label htmlFor={key}>{label}</Label>
                  <Input id={key} type="number" step="any" min="0" disabled={!canWrite} {...register(key)} />
                  <p className="text-[12px] text-[#66706A] mt-0.5">{hint}</p>
                  <FieldError message={errors[key]?.message} />
                </div>
              ))}
              <Button type="submit" className="w-full" disabled={!canWrite || isSubmitting}>{isSubmitting ? 'Saving…' : 'Save thresholds'}</Button>
            </form>
          </QueryState>
        </Section>
      </div>
    </div>
  );
}
