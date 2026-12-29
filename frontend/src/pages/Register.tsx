import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AuthShell } from '../components/layout/AppLayout';
import { Button } from '../components/ui/button';
import { Input, Label, FieldError } from '../components/ui/input';
import { Alert } from '../components/ui/alert';
import { useAuth } from '../lib/auth';

const schema = z.object({
  name: z.string().min(2, 'Enter your name'),
  email: z.string().email('Enter a valid email'),
  password: z.string().min(8, 'Use at least 8 characters'),
  organizationName: z.string().min(2, 'Enter your organisation name'),
});
type Form = z.infer<typeof schema>;

export default function Register() {
  const { register: doRegister } = useAuth(); const navigate = useNavigate();
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });
  const onSubmit = async (f: Form) => {
    setError('');
    try { await doRegister(f); navigate('/onboarding'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Registration failed.'); }
  };
  return (
    <AuthShell title="Create your workspace" sub="You will be the business owner for this organisation."
      footer={<>Already have an account? <Link className="text-[#0F766E] font-medium" to="/login">Sign in</Link></>}>
      {error && <Alert tone="error" className="mb-3">{error}</Alert>}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
        <div><Label htmlFor="name">Your name</Label><Input id="name" autoComplete="name" {...register('name')} /><FieldError message={errors.name?.message} /></div>
        <div><Label htmlFor="email">Work email</Label><Input id="email" type="email" autoComplete="email" {...register('email')} /><FieldError message={errors.email?.message} /></div>
        <div><Label htmlFor="password">Password</Label><Input id="password" type="password" autoComplete="new-password" {...register('password')} /><FieldError message={errors.password?.message} /></div>
        <div><Label htmlFor="org">Organisation name</Label><Input id="org" {...register('organizationName')} /><FieldError message={errors.organizationName?.message} /></div>
        <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? 'Creating workspace…' : 'Create workspace'}</Button>
      </form>
    </AuthShell>
  );
}
