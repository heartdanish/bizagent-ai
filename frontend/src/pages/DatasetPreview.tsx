import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { apiForm } from '../lib/api';
import { useAuth } from '../lib/auth';
import { fieldsFor, getImportFile } from '../lib/importState';
import { num, titleCase } from '../lib/format';
import { PageHeader, Section, Kpi, EmptyState } from '../components/common';
import { Button } from '../components/ui/button';
import { Select } from '../components/ui/select';
import { Alert } from '../components/ui/alert';
import { Table, THead, Th, Td, Tr } from '../components/ui/table';

export default function DatasetPreview() {
  const { canWrite } = useAuth(); const navigate = useNavigate(); const qc = useQueryClient();
  const preview = useMemo(() => {
    try { return JSON.parse(sessionStorage.getItem('bizagent_preview') || 'null'); } catch { return null; }
  }, []);
  const [file, setFile] = useState<File | null>(getImportFile());
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);
  const [mapping, setMapping] = useState<Record<string, string>>(() => ({ ...(preview?.suggestedMapping || {}) }));

  const doImport = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Re-select the file to import — browsers cannot keep it across a page refresh.');
      const clean = Object.fromEntries(Object.entries(mapping).filter(([, v]) => v));
      const form = new FormData();
      form.append('file', file); form.append('type', preview.type); form.append('mapping', JSON.stringify(clean));
      return apiForm<any>('/datasets/import', form);
    },
    onSuccess: (data) => { setResult(data); sessionStorage.removeItem('bizagent_preview'); qc.invalidateQueries(); },
    onError: (e) => setError(e instanceof Error ? e.message : 'Import failed.'),
  });

  if (!preview) return (
    <div>
      <PageHeader title="Dataset Preview" />
      <EmptyState title="No file preview in progress" sub="Choose a file in the Data Workspace first; its preview, quality score and column mapping will appear here." />
      <Link to="/data" className="inline-block mt-3 text-sm text-[#0F766E] font-medium">← Back to Data Workspace</Link>
    </div>
  );

  const columns: string[] = preview.columns || [];
  const sample: Record<string, any>[] = preview.sampleRows || [];
  const missing: Record<string, number> = preview.missingByColumn || {};
  const quality = preview.quality || {};

  if (result) return (
    <div>
      <PageHeader title="Import complete" sub={`${preview.fileName || 'Your file'} · ${titleCase(String(preview.type))}`} />
      <Alert tone="success" title="Records imported">
        {num(result.imported)} records imported, {num(result.duplicatesSkipped)} duplicates skipped
        {result.errors?.length ? `, ${num(result.errors.length)} rows rejected (listed below).` : ', no row errors.'}
      </Alert>
      {result.errors?.length > 0 && (
        <Section title="Rejected rows" className="mt-4">
          <Table><THead><Th>Row</Th><Th>Problem</Th></THead>
            <tbody>{result.errors.slice(0, 100).map((e: any, i: number) => (
              <Tr key={i}><Td>{e.row ?? '—'}</Td><Td>{e.message}</Td></Tr>))}</tbody></Table>
          {result.errors.length > 100 && <p className="text-[12px] text-[#66706A] mt-2">Showing first 100 of {result.errors.length} errors.</p>}
        </Section>
      )}
      <div className="flex gap-2 mt-4">
        <Button onClick={() => navigate('/')}><CheckCircle2 size={15} /> View Overview</Button>
        <Button variant="outline" onClick={() => navigate('/data')}>Import another file</Button>
      </div>
    </div>
  );

  return (
    <div>
      <PageHeader title="Dataset Preview" sub={`${preview.fileName || 'Uploaded file'} · ${titleCase(String(preview.type))} · step 2 of 2 — check quality and map columns, then import.`}
        actions={<Link to="/data"><Button variant="outline" size="sm"><ArrowLeft size={14} /> Back</Button></Link>} />
      {error && <Alert tone="error" className="mb-3">{error}</Alert>}
      {!file && (
        <Alert tone="warning" title="Re-select your file to finish" className="mb-3">
          <p className="mb-2">The preview was restored, but the file itself cannot survive a page refresh.</p>
          <input type="file" accept=".csv,.xlsx,.xls" className="text-sm" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </Alert>
      )}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Kpi label="Rows in file" value={num(preview.rowCount)} />
        <Kpi label="Columns detected" value={num(columns.length)} />
        <Kpi label="Duplicate rows" value={num(preview.duplicateRows)} hint="Skipped on import" />
        <Kpi label="Data quality score" value={quality.score === undefined ? '—' : `${Math.round(Number(quality.score))}/100`} />
      </div>
      {(quality.explanation || []).length > 0 && (
        <Section title="Why this quality score" className="mb-4">
          <ul className="list-disc pl-5 text-sm space-y-1">{quality.explanation.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul>
        </Section>
      )}
      <div className="grid lg:grid-cols-2 gap-4 mb-4">
        <Section title="Column mapping" sub="Match each BizAgent field to a column in your file. Leave unmapped fields blank.">
          <div className="space-y-2">
            {fieldsFor(preview.type).map((field) => (
              <div key={field} className="flex items-center justify-between gap-3">
                <label className="text-sm font-medium" htmlFor={`map-${field}`}>{titleCase(field)}</label>
                <Select id={`map-${field}`} className="w-56" value={mapping[field] || ''} disabled={!canWrite}
                  onChange={(e) => setMapping({ ...mapping, [field]: e.target.value })}>
                  <option value="">— Not in file —</option>
                  {columns.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
              </div>
            ))}
          </div>
          <Button className="mt-4 w-full" disabled={!canWrite || !file || doImport.isPending}
            onClick={() => { setError(''); doImport.mutate(); }}>
            {doImport.isPending ? 'Importing…' : `Import ${num(preview.rowCount)} rows`}
          </Button>
          {!canWrite && <p className="text-[12px] text-[#66706A] mt-2">Viewer role is read-only; importing is disabled.</p>}
        </Section>
        <Section title="Missing values by column">
          {Object.keys(missing).length === 0 ? <p className="text-sm text-[#66706A]">No missing values detected.</p> : (
            <Table><THead><Th>Column</Th><Th className="text-right">Missing</Th><Th className="text-right">Share</Th></THead>
              <tbody>{Object.entries(missing).map(([col, count]) => (
                <Tr key={col}><Td>{col}</Td><Td className="text-right tabular-nums">{num(count)}</Td>
                  <Td className="text-right tabular-nums">{preview.rowCount ? `${((Number(count) / Number(preview.rowCount)) * 100).toFixed(1)}%` : '—'}</Td></Tr>))}
              </tbody></Table>
          )}
        </Section>
      </div>
      <Section title={`Sample rows (first ${sample.length})`}>
        {sample.length === 0 ? <p className="text-sm text-[#66706A]">No sample rows returned.</p> : (
          <Table>
            <THead>{columns.map((c) => <Th key={c}>{c}</Th>)}</THead>
            <tbody>{sample.map((row, i) => (
              <Tr key={i}>{columns.map((c) => <Td key={c} className="whitespace-nowrap">{row[c] === null || row[c] === undefined ? '—' : String(row[c])}</Td>)}</Tr>))}
            </tbody>
          </Table>
        )}
      </Section>
    </div>
  );
}
