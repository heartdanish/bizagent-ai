import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Database, TrendingUp, Package, Users, Wallet, LineChart, Bot, Activity,
  Lightbulb, Bell, FileBarChart, ShieldCheck, Moon, Sun, LogOut, Menu, X,
} from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { useTheme } from '../../lib/theme';
import { titleCase } from '../../lib/format';
import { cn } from '../../lib/utils';

const NAV: { section?: string; items: { to: string; label: string; icon: any }[] }[] = [
  { items: [{ to: '/', label: 'Overview', icon: LayoutDashboard }] },
  { items: [{ to: '/data', label: 'Data Workspace', icon: Database }] },
  { section: 'Intelligence', items: [
    { to: '/sales', label: 'Sales Intelligence', icon: TrendingUp },
    { to: '/products', label: 'Product Intelligence', icon: Package },
    { to: '/customers', label: 'Customer Intelligence', icon: Users },
    { to: '/financial', label: 'Financial Intelligence', icon: Wallet },
    { to: '/predictive', label: 'Predictive Analytics', icon: LineChart },
  ]},
  { section: 'Agents', items: [
    { to: '/assistant', label: 'BizAgent Assistant', icon: Bot },
    { to: '/agents', label: 'Agent Operations', icon: Activity },
    { to: '/recommendations', label: 'Recommendations', icon: Lightbulb },
  ]},
  { section: 'Operations', items: [
    { to: '/alerts', label: 'Alerts', icon: Bell },
    { to: '/reports', label: 'Reports', icon: FileBarChart },
  ]},
  { section: 'Administration', items: [
    { to: '/team', label: 'Team Management', icon: Users },
    { to: '/settings', label: 'Settings', icon: ShieldCheck },
  ]},
];

export function AppLayout() {
  const { user, organization, logout } = useAuth();
  const { dark, toggle } = useTheme();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-4 py-4 border-b">
        <p className="font-semibold tracking-tight">BizAgent <span className="text-[#0F766E]">AI</span></p>
        <p className="text-[12px] text-[#66706A] truncate">{organization?.name || 'Your workspace'}</p>
      </div>
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
        {NAV.map((group, gi) => (
          <div key={gi}>
            {group.section && <p className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wide text-[#8A948F]">{group.section}</p>}
            {group.items.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.to === '/'} onClick={() => setOpen(false)}
                className={({ isActive }) => cn('flex items-center gap-2.5 rounded-md px-2 py-[7px] text-sm',
                  isActive ? 'bg-[#E6F2F0] text-[#115E59] font-medium dark:bg-[#0F766E]/20 dark:text-[#5EEAD4]' : 'text-[#3D4742] hover:bg-[#F1F3F1] dark:text-[#C9D1CC] dark:hover:bg-white/5')}>
                <item.icon size={16} /> {item.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="border-t px-3 py-3">
        <p className="text-sm font-medium truncate">{user?.name}</p>
        <p className="text-[12px] text-[#66706A] truncate">{user?.email}</p>
        <p className="text-[12px] text-[#66706A]">{user ? titleCase(user.role) : ''}</p>
        <div className="flex gap-1 mt-2">
          <button onClick={toggle} className="flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-[12px] hover:bg-[#F1F3F1] dark:hover:bg-white/5">
            {dark ? <Sun size={13} /> : <Moon size={13} />} {dark ? 'Light' : 'Dark'}
          </button>
          <button onClick={async () => { await logout(); navigate('/login'); }} className="flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-[12px] hover:bg-[#F1F3F1] dark:hover:bg-white/5">
            <LogOut size={13} /> Sign out
          </button>
        </div>
      </div>
    </div>
  );
  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[232px] border-r bg-white dark:bg-[#171C1B] lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[248px] bg-white dark:bg-[#171C1B]">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-[232px]">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b bg-[#FAFAF8]/95 dark:bg-[#141817]/95 px-4 py-2.5 lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Open menu" className="p-1.5 rounded border bg-white dark:bg-transparent"><Menu size={16} /></button>
          <p className="font-semibold text-sm">BizAgent AI</p>
          {open && <X className="hidden" />}
        </header>
        <main className="mx-auto max-w-[1280px] px-4 py-5 sm:px-6"><Outlet /></main>
      </div>
    </div>
  );
}
export function AuthShell({ title, sub, children, footer }: { title: string; sub: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-start justify-center px-4 pt-[8vh] pb-10">
      <div className="w-full max-w-[420px]">
        <p className="font-semibold tracking-tight text-lg">BizAgent <span className="text-[#0F766E]">AI</span></p>
        <p className="text-sm text-[#66706A] mb-6">Multi-agent business intelligence for Indian SMBs.</p>
        <div className="border rounded-md bg-white dark:bg-[#1B201F] p-5">
          <h1 className="text-lg font-semibold">{title}</h1>
          <p className="text-sm text-[#66706A] mt-0.5 mb-4">{sub}</p>
          {children}
        </div>
        {footer && <div className="mt-4 text-sm text-center text-[#66706A]">{footer}</div>}
      </div>
    </div>
  );
}
