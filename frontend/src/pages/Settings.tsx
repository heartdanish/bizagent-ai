import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Moon, Sun } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useTheme } from '../lib/theme';
import { dateTimeFmt, titleCase } from '../lib/format';
import { PageHeader, Section, QueryState, DataTable } from '../components/common';
import { Button } from '../components/ui/button';
import { Input, Label, FieldError } from '../components/ui/input';
import { Select } from '../components/ui/select';
import { Tabs } from '../components/ui/tabs';
import { Badge } from '../components/ui/badge';
import { Alert } from '../components/ui/alert';

const orgSchema = z.object({
  organizationName: z.string().min(2, 'Enter the organisation name'),
  industry: z.string().min(1), currency: z.string().min(1),
  aiProvider: z.string(), aiModel: z.string(),
});
type OrgForm = z.infer<typeof orgSchema>;
const INDUSTRIES = ['Retail', 'E-commerce', 'Wholesale & Distribution', 'Manufacturing', 'Food & Beverage', 'Pharmacy & Healthcare', 'Electronics', 'Fashion & Apparel', 'Services', 'Other'];

export default function Settings() {
  const { user, organization, setOrganization, isAdmin } = useAuth();
  const { dark, setDark } = useTheme();
  const [tab, setTab] = useState('profile');
  const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api<any>('/settings') });
  const audit = useQuery({ queryKey: ['audit-logs'], queryFn: () => api<any>('/audit-logs'), enabled: tab === 'audit' && isAdmin });
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<OrgForm>({ resolver: zodResolver(orgSchema) });
  useEffect(() => {
    const s = settings.data?.settings || settings.data || {};
    reset({
      organizationName: s.organizationName || s.organization?.name || organization?.name || '',
      industry: s.industry || organization?.industry || 'Retail',
      currency: s.currency || organization?.currency || 'INR',
      aiProvider: s.ai?.provider || '', aiModel: s.ai?.model || '',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.data]);

  const save = async (f: OrgForm) => {
    setError(''); setNotice('');
    try {
      const r = await api<any>('/settings', { method: 'PUT', body: {
        organizationName: f.organizationName, industry: f.industry, currency: f.currency,
        ai: { provider: f.aiProvider || undefined, model: f.aiModel || undefined },
      } });
      if (r?.organization) setOrganization(r.organization);
      else if (organization) setOrganization({ ...organization, name: f.organizationName, industry: f.industry, currency: f.currency });
      setNotice('Settings saved.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save settings.'); }
  };
  const logs: any[] = audit.data?.logs || audit.data?.auditLogs || (Array.isArray(audit.data) ? audit.data : []);

  return (
    <div>
      <PageHeader title="Settings" sub="Profile, organisation, AI provider, appearance and the audit trail." />
      {error && <Alert tone="error" className="mb-3">{error}</Alert>}
      {notice && <Alert tone="success" className="mb-3">{notice}</Alert>}
      <Tabs value={tab} onChange={setTab} tabs={[
        { value: 'profile', label: 'Profile' }, { value: 'organization', label: 'Organisation' },
        { value: 'ai', label: 'AI provider' }, { value: 'theme', label: 'Appearance' },
        { value: 'audit', label: 'Audit logs' },
      ]} />
      <div className="mt-4 max-w-3xl">
        {tab === 'profile' && (
          <Section title="Your profile">
            <dl className="text-sm space-y-2">
              {[['Name', user?.name], ['Email', user?.email], ['Role', user ? titleCase(user.role) : '—'], ['Organisation', organization?.name]].map(([k, v]) => (
                <div key={k} className="flex justify-between border-b pb-2"><dt className="text-[#66706A]">{k}</dt><dd className="font-medium">{v || '—'}</dd></div>
              ))}
            </dl>
            <p className="text-[12px] text-[#66706A] mt-3">Role changes are made by an owner or super admin under Team Management.</p>
          </Section>
        )}
        {(tab === 'organization' || tab === 'ai') && (
          <QueryState isLoading={settings.isLoading} error={settings.error} refetch={settings.refetch}>
            {!isAdmin && <Alert tone="warning" className="mb-3">Only owners and super admins can change {tab === 'ai' ? 'AI provider' : 'organisation'} settings. Fields are read-only for your role.</Alert>}
            <form onSubmit={handleSubmit(save)}>
              {tab === 'organization' ? (
                <Section title="Organisation">
                  <div className="space-y-3">
                    <div><Label htmlFor="orgname">Organisation name</Label><Input id="orgname" disabled={!isAdmin} {...register('organizationName')} /><FieldError message={errors.organizationName?.message} /></div>
                    <div><Label htmlFor="industry">Industry</Label>
                      <Select id="industry" className="w-full" disabled={!isAdmin} {...register('industry')}>{INDUSTRIES.map((i) => <option key={i}>{i}</option>)}</Select></div>
                    <div><Label htmlFor="currency">Currency</Label>
                      <Select id="currency" className="w-full" disabled={!isAdmin} {...register('currency')}>
                        <option value="INR">INR (₹)</option><option value="USD">USD ($)</option><option value="AED">AED</option>
                      </Select>
                      <p className="text-[12px] text-[#66706A] mt-0.5">Figures across BizAgent are formatted in Indian numbering (₹, en-IN).</p></div>
                  </div>
                </Section>
              ) : (
                <Section title="AI provider" sub="Optional. Agents always calculate from your records; a language model, if configured on the AI service, only rephrases the evidence-grounded answer.">
                  <div className="space-y-3">
                    <div><Label htmlFor="aiprovider">Provider</Label>
                      <Select id="aiprovider" className="w-full" disabled={!isAdmin} {...register('aiProvider')}>
                        <option value="">None — deterministic agent answers</option>
                        <option value="ollama">Ollama (local)</option>
                        <option value="openai-compatible">OpenAI-compatible API</option>
                      </Select></div>
                    <div><Label htmlFor="aimodel">Model name</Label>
                      <Input id="aimodel" placeholder="e.g. qwen2.5" disabled={!isAdmin} {...register('aiModel')} />
                      <p className="text-[12px] text-[#66706A] mt-0.5">API keys are configured on the AI service via environment variables — never entered or stored in the browser.</p></div>
                  </div>
                </Section>
              )}
              {isAdmin && <Button type="submit" className="mt-3" disabled={isSubmitting}>{isSubmitting ? 'Saving…' : 'Save settings'}</Button>}
            </form>
          </QueryState>
        )}
        {tab === 'theme' && (
          <Section title="Appearance" sub="Stored on this device only.">
            <div className="flex gap-2">
              <Button variant={!dark ? 'default' : 'outline'} onClick={() => setDark(false)}><Sun size={15} /> Light</Button>
              <Button variant={dark ? 'default' : 'outline'} onClick={() => setDark(true)}><Moon size={15} /> Dark</Button>
            </div>
          </Section>
        )}
        {tab === 'audit' && (
          !isAdmin
            ? <Alert tone="warning" title="Admin access required">Audit logs are restricted to business owners and super admins.</Alert>
            : <Section title="Audit logs" sub="Who did what in this organisation.">
                <QueryState isLoading={audit.isLoading} error={audit.error} refetch={audit.refetch}>
                  <DataTable rows={logs} searchKeys={['action', 'actorName', 'entity']} searchPlaceholder="Search audit logs…" emptyTitle="No audit entries yet" columns={[
                    { key: 'action', label: 'Action', render: (r) => <Badge>{titleCase(String(r.action || '—'))}</Badge> },
                    { key: 'actorName', label: 'Actor', render: (r) => r.actorName || r.userName || r.actor || '—' },
                    { key: 'entity', label: 'Entity', render: (r) => r.entity || r.resource || '—' },
                    { key: 'detail', label: 'Detail', render: (r) => r.detail || r.description || '—' },
                    { key: 'createdAt', label: 'When', render: (r) => dateTimeFmt(r.createdAt) },
                  ]} />
                </QueryState>
              </Section>
        )}
      </div>
    </div>
  );
}
