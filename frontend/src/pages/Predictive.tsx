import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { inr, num, pct, dateFmt, dateTimeFmt, titleCase } from '../lib/format';
import { PageHeader, Section, Kpi, QueryState, DataTable } from '../components/common';
import { ForecastChart } from '../components/charts/Charts';
import { Button } from '../components/ui/button';
import { Select } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Alert } from '../components/ui/alert';

export default function Predictive() {
  const { canWrite } = useAuth();
  const [horizon, setHorizon] = useState(30);
  const [error, setError] = useState('');
  const history = useQuery({ queryKey: ['predictions-history'], queryFn: () => api<any>('/predictions') });
  const onErr = (e: unknown) => setError(e instanceof Error ? e.message : 'Prediction failed. Is the AI service running?');
  const forecast = useMutation({ mutationFn: () => api<any>('/predictions/forecast', { method: 'POST', body: { horizonDays: horizon } }), onError: onErr });
  const churn = useMutation({ mutationFn: () => api<any>('/predictions/churn', { method: 'POST', body: {} }), onError: onErr });
  const anomalies = useMutation({ mutationFn: () => api<any>('/predictions/anomalies', { method: 'POST', body: {} }), onError: onErr });
  const f = forecast.data; const c = churn.data; const a = anomalies.data;
  const past: any[] = history.data?.predictions || history.data?.history || (Array.isArray(history.data) ? history.data : []);

  return (
    <div>
      <PageHeader title="Predictive Analytics" sub="Forecasts, churn risk and anomaly detection from the AI service. Models report their own error metrics — treat projections as estimates, not promises." />
      {error && <Alert tone="error" title="Prediction unavailable" className="mb-3">{error}</Alert>}
      {!canWrite && <Alert tone="warning" className="mb-3">Viewer role is read-only: you can see past prediction runs, but running new models is disabled.</Alert>}
      <div className="space-y-4">
        <Section title="Revenue forecast" actions={
          <div className="flex items-center gap-2">
            <Select aria-label="Forecast horizon" value={horizon} onChange={(e) => setHorizon(Number(e.target.value))} disabled={!canWrite}>
              {[7, 14, 30, 60, 90].map((d) => <option key={d} value={d}>Next {d} days</option>)}
            </Select>
            <Button size="sm" disabled={!canWrite || forecast.isPending} onClick={() => { setError(''); forecast.mutate(); }}>
              <Play size={13} /> {forecast.isPending ? 'Forecasting…' : 'Run forecast'}
            </Button>
          </div>}>
          {!f ? <p className="text-sm text-[#66706A]">Run a forecast to project daily revenue with a confidence band, based on your completed-order history.</p> : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2 text-sm">
                <Badge tone="teal">{f.model || 'Forecast model'}{f.version ? ` · v${f.version}` : ''}</Badge>
                {f.metrics && <span className="text-[#66706A]">Backtest error — MAE {inr(f.metrics.mae)} · RMSE {inr(f.metrics.rmse)} · MAPE {pct(f.metrics.mape)}</span>}
              </div>
              <ForecastChart history={f.history || []} forecast={f.forecast || []} />
              {f.note && <p className="text-[12px] text-[#66706A]">{f.note}</p>}
              <DataTable rows={(f.forecast || []).slice(0, 14)} emptyTitle="No forecast points" columns={[
                { key: 'date', label: 'Date', render: (r) => dateFmt(r.date) },
                { key: 'predicted', label: 'Predicted', align: 'right', render: (r) => inr(r.predicted) },
                { key: 'lower', label: 'Lower bound', align: 'right', render: (r) => inr(r.lower) },
                { key: 'upper', label: 'Upper bound', align: 'right', render: (r) => inr(r.upper) },
              ]} />
            </div>
          )}
        </Section>
        <div className="grid lg:grid-cols-2 gap-4">
          <Section title="Customer churn prediction" actions={
            <Button size="sm" disabled={!canWrite || churn.isPending} onClick={() => { setError(''); churn.mutate(); }}>
              <Play size={13} /> {churn.isPending ? 'Scoring…' : 'Score churn risk'}
            </Button>}>
            {!c ? <p className="text-sm text-[#66706A]">Scores every customer on recency, frequency and spend patterns, and lists those most likely to stop buying.</p> : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <Kpi label="Precision" value={pct(Number(c.metrics?.precision) * 100, 0)} />
                  <Kpi label="Recall" value={pct(Number(c.metrics?.recall) * 100, 0)} />
                  <Kpi label="F1" value={c.metrics?.f1 === undefined ? '—' : Number(c.metrics.f1).toFixed(2)} />
                  <Kpi label="ROC AUC" value={c.metrics?.rocAuc === undefined ? '—' : Number(c.metrics.rocAuc).toFixed(2)} />
                </div>
                {c.model && <Badge tone="teal">{c.model}</Badge>}
                <DataTable rows={c.atRisk || []} searchKeys={['name']} searchPlaceholder="Search customer…" emptyTitle="No customers flagged at risk" columns={[
                  { key: 'name', label: 'Customer' },
                  { key: 'probability', label: 'Churn probability', align: 'right', render: (r) => {
                    const p = Number(r.probability); const v = p <= 1 ? p * 100 : p;
                    return <Badge tone={v >= 70 ? 'red' : v >= 40 ? 'amber' : 'green'}>{pct(v, 0)}</Badge>;
                  } },
                ]} />
              </div>
            )}
          </Section>
          <Section title="Revenue anomalies" actions={
            <Button size="sm" disabled={!canWrite || anomalies.isPending} onClick={() => { setError(''); anomalies.mutate(); }}>
              <Play size={13} /> {anomalies.isPending ? 'Scanning…' : 'Detect anomalies'}
            </Button>}>
            {!a ? <p className="text-sm text-[#66706A]">Flags days where revenue moved far outside its normal range, with the reason the model assigned.</p> : (
              <DataTable rows={a.anomalies || []} emptyTitle="No anomalies detected" columns={[
                { key: 'date', label: 'Date', render: (r) => dateFmt(r.date) },
                { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => inr(r.revenue) },
                { key: 'score', label: 'Score', align: 'right', render: (r) => (r.score === undefined ? '—' : Number(r.score).toFixed(2)) },
                { key: 'reason', label: 'Reason' },
              ]} />
            )}
          </Section>
        </div>
        <Section title="Past prediction runs">
          <QueryState isLoading={history.isLoading} error={history.error} refetch={history.refetch}>
            <DataTable rows={past} searchKeys={['type', 'model', 'status']} searchPlaceholder="Search runs…" emptyTitle="No prediction runs yet" columns={[
              { key: 'type', label: 'Type', render: (r) => titleCase(String(r.type || r.kind || 'prediction')) },
              { key: 'model', label: 'Model', render: (r) => r.model || '—' },
              { key: 'createdAt', label: 'Run at', render: (r) => dateTimeFmt(r.createdAt) },
              { key: 'summary', label: 'Summary', render: (r) => r.summary || r.note || (r.metrics ? Object.entries(r.metrics).map(([k, v]) => `${k}: ${typeof v === 'number' ? Number(v).toFixed(2) : v}`).join(' · ') : '—') },
              { key: 'status', label: 'Status', render: (r) => <Badge>{titleCase(String(r.status || 'completed'))}</Badge> },
            ]} />
          </QueryState>
          <p className="text-[12px] text-[#66706A] mt-2">{num(past.length)} recorded run{past.length === 1 ? '' : 's'}.</p>
        </Section>
      </div>
    </div>
  );
}
