import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Sparkles } from 'lucide-react';
import { AuthShell } from '../components/layout/AppLayout';
import { Button } from '../components/ui/button';
import { Input, Label, FieldError } from '../components/ui/input';
import { Alert } from '../components/ui/alert';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';

const schema = z.object({ email: z.string().email('Enter a valid email'), password: z.string().min(1, 'Password is required') });
type Form = z.infer<typeof schema>;

export default function Login() {
  const { login, demo } = useAuth(); const navigate = useNavigate();
  const [error, setError] = useState(''); const [demoBusy, setDemoBusy] = useState(false);
  const [forgot, setForgot] = useState(false); const [forgotMsg, setForgotMsg] = useState('');
  const { register, handleSubmit, getValues, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });

  const onSubmit = async (f: Form) => {
    setError('');
    try { await login(f.email, f.password); navigate('/'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Sign-in failed.'); }
  };
  const onDemo = async () => {
    setError(''); setDemoBusy(true);
    try { await demo(); navigate('/'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Demo sign-in failed.'); }
    finally { setDemoBusy(false); }
  };
  const onForgot = async () => {
    const email = getValues('email');
    if (!email) { setError('Enter your email above first, then request a reset link.'); return; }
    setError('');
    try { await api('/auth/forgot-password', { method: 'POST', body: { email } }); setForgotMsg('If an account exists for that email, a password reset link has been sent.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Request failed.'); }
  };

  return (
    <AuthShell title="Sign in" sub="Access your organisation's intelligence workspace."
      footer={<>New to BizAgent AI? <Link className="text-[#0F766E] font-medium" to="/register">Create an account</Link></>}>
      {error && <Alert tone="error" className="mb-3">{error}</Alert>}
      {forgotMsg && <Alert tone="success" className="mb-3">{forgotMsg}</Alert>}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
        <div><Label htmlFor="email">Email</Label><Input id="email" type="email" autoComplete="email" {...register('email')} /><FieldError message={errors.email?.message} /></div>
        <div><Label htmlFor="password">Password</Label><Input id="password" type="password" autoComplete="current-password" {...register('password')} /><FieldError message={errors.password?.message} /></div>
        <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? 'Signing in…' : 'Sign in'}</Button>
      </form>
      <button className="text-[13px] text-[#0F766E] mt-3" onClick={() => { setForgot(!forgot); if (!forgot) void onForgot(); }}>
        Forgot your password?
      </button>
      <div className="flex items-center gap-3 my-4"><div className="h-px flex-1 bg-[#E3E6E2]" /><span className="text-[12px] text-[#8A948F]">or</span><div className="h-px flex-1 bg-[#E3E6E2]" /></div>
      <Button variant="secondary" className="w-full" onClick={onDemo} disabled={demoBusy}>
        <Sparkles size={15} /> {demoBusy ? 'Preparing demo workspace…' : 'Explore demo workspace'}
      </Button>
      <p className="text-[12px] text-[#66706A] mt-2 text-center">One click, no sign-up. Demo figures are labelled as demonstration data throughout.</p>
    </AuthShell>
  );
}
