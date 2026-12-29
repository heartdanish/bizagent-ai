import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Upload, Download, RotateCcw, FileSpreadsheet } from 'lucide-react';
import { api, apiDownload, apiForm } from '../lib/api';
import { useAuth } from '../lib/auth';
import { DATASET_TYPES, setImportFile } from '../lib/importState';
import { num, dateTimeFmt, titleCase } from '../lib/format';
import { PageHeader, Section, QueryState, DataTable } from '../components/common';
import { Button } from '../components/ui/button';
import { Select } from '../components/ui/select';
import { Badge, statusTone } from '../components/ui/badge';
import { Alert } from '../components/ui/alert';
import { Dialog } from '../components/ui/dialog';

export default function DataWorkspace() {
  const { canWrite } = useAuth(); const navigate = useNavigate(); const qc = useQueryClient();
  const [type, setType] = useState('orders');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState(''); const [rollbackId, setRollbackId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const datasets = useQuery({ queryKey: ['datasets'], queryFn: () => api<any>('/datasets') });
  const preview = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Choose a CSV or Excel file first.');
      const form = new FormData(); form.append('file', file); form.append('type', type);
      return apiForm<any>('/datasets/preview', form);
    },
    onSuccess: (data) => {
      setImportFile(file);
      sessionStorage.setItem('bizagent_preview', JSON.stringify({ ...data, type: data.type || type, fileName: file?.name }));
      navigate('/data/preview');
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Preview failed.'),
  });
  const rollback = useMutation({
    mutationFn: (id: string) => api(`/datasets/${id}`, { method: 'DELETE' }),
    onSuccess: () => { setRollbackId(null); setNotice('Import rolled back. Records created by that import were removed.'); qc.invalidateQueries(); },
    onError: (e) => setError(e instanceof Error ? e.message : 'Rollback failed.'),
  });
  const download = async (id: string) => {
    setError('');
    try { await apiDownload(`/datasets/${id}/download`, { filename: `dataset-${id}.csv` }); }
    catch (e) { setError(e instanceof Error ? e.message : 'Download failed.'); }
  };

  return (
    <div>
      <PageHeader title="Data Workspace" sub="Import products, customers, orders, inventory, returns and expenses from CSV or Excel. Nothing is saved until you confirm the column mapping." />
      {error && <Alert tone="error" className="mb-3">{error}</Alert>}
      {notice && <Alert tone="success" className="mb-3">{notice}</Alert>}
      {!canWrite && <Alert tone="warning" className="mb-3">Your viewer role is read-only: you can inspect import history and download datasets, but not import or roll back.</Alert>}
      <Section title="Import a file" sub="Step 1 of 2 — choose the data type and file. You will preview and map columns next." className="mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[13px] font-medium mb-1" htmlFor="dtype">Data type</label>
            <Select id="dtype" value={type} onChange={(e) => setType(e.target.value)} disabled={!canWrite}>
              {DATASET_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </Select>
          </div>
          <div>
            <label className="block text-[13px] font-medium mb-1" htmlFor="dfile">File (CSV / XLSX)</label>
            <input id="dfile" ref={fileRef} type="file" accept=".csv,.xlsx,.xls" disabled={!canWrite}
              className="block text-sm file:mr-2 file:rounded-md file:border file:bg-white file:px-3 file:py-1.5 file:text-sm dark:file:bg-transparent"
              onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </div>
          <Button disabled={!canWrite || !file || preview.isPending} onClick={() => { setError(''); preview.mutate(); }}>
            <Upload size={15} /> {preview.isPending ? 'Reading file…' : 'Preview file'}
          </Button>
          {file && <span className="text-sm text-[#66706A] flex items-center gap-1"><FileSpreadsheet size={15} /> {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)</span>}
        </div>
        <p className="text-[12px] text-[#66706A] mt-3">Expected fields for {DATASET_TYPES.find((t) => t.value === type)?.label}: {DATASET_TYPES.find((t) => t.value === type)?.fields.join(', ')}. Column names in your file do not need to match — you map them in the next step.</p>
      </Section>
      <Section title="Import history" sub="Every import is recorded and can be rolled back or downloaded.">
        <QueryState isLoading={datasets.isLoading} error={datasets.error} refetch={datasets.refetch}>
          <DataTable rows={datasets.data?.datasets || []} searchKeys={['fileName', 'type', 'status']} searchPlaceholder="Search imports…"
            emptyTitle="No imports yet" columns={[
              { key: 'fileName', label: 'File', render: (r) => <div><p className="font-medium">{r.fileName}</p><p className="text-[12px] text-[#66706A]">{dateTimeFmt(r.createdAt)}</p></div> },
              { key: 'type', label: 'Type', render: (r) => titleCase(String(r.type)) },
              { key: 'rowCount', label: 'Rows', align: 'right', render: (r) => num(r.rowCount) },
              { key: 'importedCount', label: 'Imported', align: 'right', render: (r) => num(r.importedCount) },
              { key: 'duplicateCount', label: 'Duplicates', align: 'right', render: (r) => num(r.duplicateCount) },
              { key: 'errorCount', label: 'Errors', align: 'right', render: (r) => num(r.errorCount) },
              { key: 'qualityScore', label: 'Quality', align: 'right', render: (r) => (r.qualityScore === undefined || r.qualityScore === null ? '—' : `${Math.round(Number(r.qualityScore))}/100`) },
              { key: 'source', label: 'Source', render: (r) => r.source === 'demo' ? <Badge tone="amber">Demonstration data</Badge> : <Badge>{titleCase(String(r.source || 'imported'))}</Badge> },
              { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{titleCase(String(r.status || '—'))}</Badge> },
              { key: 'actions', label: '', sortable: false, render: (r) => (
                <div className="flex gap-1 justify-end">
                  <Button size="sm" variant="outline" onClick={() => download(String(r.id))}><Download size={13} /> CSV</Button>
                  {canWrite && <Button size="sm" variant="ghost" onClick={() => setRollbackId(String(r.id))}><RotateCcw size={13} /> Rollback</Button>}
                </div>) },
            ]} />
        </QueryState>
      </Section>
      <Dialog open={!!rollbackId} onClose={() => setRollbackId(null)} title="Roll back this import?">
        <p className="text-sm text-[#66706A]">Records created by this import will be removed from your workspace. This cannot be undone; you can re-import the file afterwards.</p>
        <div className="flex justify-end gap-2 mt-4">
          <Button variant="outline" onClick={() => setRollbackId(null)}>Cancel</Button>
          <Button variant="destructive" disabled={rollback.isPending} onClick={() => rollbackId && rollback.mutate(rollbackId)}>
            {rollback.isPending ? 'Rolling back…' : 'Roll back import'}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
