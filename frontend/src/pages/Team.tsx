import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { UserPlus, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { dateFmt, titleCase } from '../lib/format';
import { PageHeader, Section, QueryState, DataTable } from '../components/common';
import { Button } from '../components/ui/button';
import { Input, Label, FieldError } from '../components/ui/input';
import { Select } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Alert } from '../components/ui/alert';
import { Dialog } from '../components/ui/dialog';

const ROLES = [
  { value: 'business_owner', label: 'Business owner' },
  { value: 'business_analyst', label: 'Business analyst' },
  { value: 'viewer', label: 'Viewer (read-only)' },
];
const schema = z.object({
  name: z.string().min(2, 'Enter a name'),
  email: z.string().email('Enter a valid email'),
  role: z.string().min(1),
  password: z.string().optional().refine((v) => !v || v.length >= 8, 'Use at least 8 characters, or leave blank for an invite'),
});
type Form = z.infer<typeof schema>;

export default function Team() {
  const { isAdmin, user } = useAuth(); const qc = useQueryClient();
  const [open, setOpen] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const [removeId, setRemoveId] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['team'], queryFn: () => api<any>('/team'), enabled: isAdmin });
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema), defaultValues: { role: 'business_analyst' },
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: ['team'] });
  const add = async (f: Form) => {
    setError('');
    try {
      await api('/team', { method: 'POST', body: { name: f.name, email: f.email, role: f.role, ...(f.password ? { password: f.password } : {}) } });
      setOpen(false); reset({ role: 'business_analyst' });
      setNotice(f.password ? `${f.name} added — share the password with them securely.` : `Invite created for ${f.email}. The server issued a one-time invite; no password is shown here.`);
      invalidate();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not add member.'); }
  };
  const changeRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) => api(`/team/${id}`, { method: 'PATCH', body: { role } }),
    onSuccess: invalidate, onError: (e) => setError(e instanceof Error ? e.message : 'Role change failed.'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/team/${id}`, { method: 'DELETE' }),
    onSuccess: () => { setRemoveId(null); invalidate(); },
    onError: (e) => setError(e instanceof Error ? e.message : 'Removal failed.'),
  });

  if (!isAdmin) return (
    <div>
      <PageHeader title="Team Management" />
      <Alert tone="warning" title="Admin access required">
        Team management is restricted to business owners and super admins. Your role ({user ? titleCase(user.role) : '—'}) can use the analytics, assistant and reports areas.
      </Alert>
    </div>
  );
  const rows: any[] = q.data?.team || q.data?.members || (Array.isArray(q.data) ? q.data : []);
  return (
    <div>
      <PageHeader title="Team Management" sub="Who can access this organisation, and with what role. Viewers are read-only; analysts cannot administer team or settings."
        actions={<Button onClick={() => { setError(''); setOpen(true); }}><UserPlus size={15} /> Add member</Button>} />
      {error && <Alert tone="error" className="mb-3">{error}</Alert>}
      {notice && <Alert tone="success" className="mb-3">{notice}</Alert>}
      <Section title="Members">
        <QueryState isLoading={q.isLoading} error={q.error} refetch={q.refetch}>
          <DataTable rows={rows} searchKeys={['name', 'email', 'role']} searchPlaceholder="Search members…" emptyTitle="No team members returned" columns={[
            { key: 'name', label: 'Name', render: (r) => <div><p className="font-medium">{r.name}{r.id === user?.id && <Badge tone="teal" className="ml-1.5">You</Badge>}</p><p className="text-[12px] text-[#66706A]">{r.email}</p></div> },
            { key: 'role', label: 'Role', render: (r) => r.id === user?.id
              ? <Badge>{titleCase(String(r.role))}</Badge>
              : <Select aria-label={`Role for ${r.name}`} value={r.role} disabled={changeRole.isPending}
                  onChange={(e) => changeRole.mutate({ id: String(r.id), role: e.target.value })}>
                  {ROLES.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
                  {r.role === 'super_admin' && <option value="super_admin">Super admin</option>}
                </Select> },
            { key: 'createdAt', label: 'Joined', render: (r) => dateFmt(r.createdAt) },
            { key: 'actions', label: '', sortable: false, render: (r) => r.id !== user?.id && (
              <Button size="sm" variant="ghost" onClick={() => setRemoveId(String(r.id))}><Trash2 size={13} /> Remove</Button>) },
          ]} />
        </QueryState>
      </Section>
      <Dialog open={open} onClose={() => setOpen(false)} title="Add team member">
        {error && <Alert tone="error" className="mb-3">{error}</Alert>}
        <form onSubmit={handleSubmit(add)} className="space-y-3">
          <div><Label htmlFor="tname">Name</Label><Input id="tname" {...register('name')} /><FieldError message={errors.name?.message} /></div>
          <div><Label htmlFor="temail">Email</Label><Input id="temail" type="email" {...register('email')} /><FieldError message={errors.email?.message} /></div>
          <div><Label htmlFor="trole">Role</Label>
            <Select id="trole" className="w-full" {...register('role')}>{ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select></div>
          <div><Label htmlFor="tpassword">Temporary password (optional)</Label>
            <Input id="tpassword" type="password" autoComplete="new-password" {...register('password')} />
            <p className="text-[12px] text-[#66706A] mt-0.5">Leave blank and the server creates a one-time invite instead.</p>
            <FieldError message={errors.password?.message} /></div>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Adding…' : 'Add member'}</Button>
          </div>
        </form>
      </Dialog>
      <Dialog open={!!removeId} onClose={() => setRemoveId(null)} title="Remove this member?">
        <p className="text-sm text-[#66706A]">They will immediately lose access to this organisation.</p>
        <div className="flex justify-end gap-2 mt-4">
          <Button variant="outline" onClick={() => setRemoveId(null)}>Cancel</Button>
          <Button variant="destructive" disabled={remove.isPending} onClick={() => removeId && remove.mutate(removeId)}>
            {remove.isPending ? 'Removing…' : 'Remove member'}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
