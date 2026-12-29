import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, TOKEN_KEY } from './api';
import type { AuthResponse, Organization, User } from './types';

interface AuthCtx {
  user: User | null; organization: Organization | null; loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (b: { name: string; email: string; password: string; organizationName: string }) => Promise<void>;
  demo: () => Promise<void>; logout: () => Promise<void>;
  setOrganization: (o: Organization) => void;
  canWrite: boolean; isAdmin: boolean;
}
const Ctx = createContext<AuthCtx | null>(null);
const USER_KEY = 'bizagent_user'; const ORG_KEY = 'bizagent_org';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => { try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; } });
  const [organization, setOrg] = useState<Organization | null>(() => { try { return JSON.parse(localStorage.getItem(ORG_KEY) || 'null'); } catch { return null; } });
  const [loading, setLoading] = useState(!!localStorage.getItem(TOKEN_KEY));

  const apply = (r: AuthResponse) => {
    localStorage.setItem(TOKEN_KEY, r.token);
    localStorage.setItem(USER_KEY, JSON.stringify(r.user));
    localStorage.setItem(ORG_KEY, JSON.stringify(r.organization));
    setUser(r.user); setOrg(r.organization);
  };
  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) { setLoading(false); return; }
    api<{ user: User; organization: Organization }>('/auth/me')
      .then((r) => { setUser(r.user); setOrg(r.organization); localStorage.setItem(USER_KEY, JSON.stringify(r.user)); localStorage.setItem(ORG_KEY, JSON.stringify(r.organization)); })
      .catch(() => { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); localStorage.removeItem(ORG_KEY); setUser(null); setOrg(null); })
      .finally(() => setLoading(false));
  }, []);

  const value: AuthCtx = {
    user, organization, loading,
    login: async (email, password) => apply(await api<AuthResponse>('/auth/login', { method: 'POST', body: { email, password } })),
    register: async (b) => apply(await api<AuthResponse>('/auth/register', { method: 'POST', body: b })),
    demo: async () => apply(await api<AuthResponse>('/auth/demo', { method: 'POST', body: {} })),
    logout: async () => {
      try { await api('/auth/logout', { method: 'POST', body: {} }); } catch { /* local logout regardless */ }
      localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); localStorage.removeItem(ORG_KEY);
      setUser(null); setOrg(null);
    },
    setOrganization: (o) => { setOrg(o); localStorage.setItem(ORG_KEY, JSON.stringify(o)); },
    canWrite: !!user && user.role !== 'viewer',
    isAdmin: !!user && (user.role === 'super_admin' || user.role === 'business_owner'),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useAuth() { const c = useContext(Ctx); if (!c) throw new Error('useAuth outside provider'); return c; }
