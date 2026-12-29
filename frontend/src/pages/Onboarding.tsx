import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Database, ArrowRight } from 'lucide-react';
import { AuthShell } from '../components/layout/AppLayout';
import { Button } from '../components/ui/button';
import { Input, Label, FieldError } from '../components/ui/input';
import { Select } from '../components/ui/select';
import { Alert } from '../components/ui/alert';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';

const schema = z.object({
  organizationName: z.string().min(2, 'Enter your organisation name'),
  industry: z.string().min(1, 'Select an industry'),
  currency: z.string().min(1),
});
type Form = z.infer<typeof schema>;
const INDUSTRIES = ['Retail', 'E-commerce', 'Wholesale & Distribution', 'Manufacturing', 'Food & Beverage', 'Pharmacy & Healthcare', 'Electronics', 'Fashion & Apparel', 'Services', 'Other'];

export default function Onboarding() {
  const { organization, setOrganization } = useAuth(); const navigate = useNavigate();
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { organizationName: organization?.name || '', industry: organization?.industry || 'Retail', currency: organization?.currency || 'INR' },
  });
  const onSubmit = async (f: Form) => {
    setError('');
    try {
      const r = await api<any>('/settings', { method: 'PUT', body: f });
      if (r?.organization) setOrganization(r.organization);
      else if (organization) setOrganization({ ...organization, name: f.organizationName, industry: f.industry, currency: f.currency });
      navigate('/data');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save organisation settings.'); }
  };
  return (
    <AuthShell title="Set up your organisation" sub="Two minutes now; you can change all of this later in Settings.">
      {error && <Alert tone="error" className="mb-3">{error}</Alert>}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
        <div><Label htmlFor="org">Organisation name</Label><Input id="org" {...register('organizationName')} /><FieldError message={errors.organizationName?.message} /></div>
        <div><Label htmlFor="industry">Industry</Label>
          <Select id="industry" className="w-full" {...register('industry')}>{INDUSTRIES.map((i) => <option key={i}>{i}</option>)}</Select>
          <FieldError message={errors.industry?.message} /></div>
        <div><Label htmlFor="currency">Currency</Label>
          <Select id="currency" className="w-full" {...register('currency')}><option value="INR">INR (₹)</option><option value="USD">USD ($)</option><option value="AED">AED</option></Select></div>
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          <Database size={15} /> {isSubmitting ? 'Saving…' : 'Save and import your data'} <ArrowRight size={15} />
        </Button>
      </form>
      <button className="text-[13px] text-[#66706A] mt-3 w-full text-center" onClick={() => navigate('/')}>Skip for now — go to Overview</button>
    </AuthShell>
  );
}
