import { describe, it, expect } from 'vitest';
import { signToken, verifyToken, orgFilter } from '../src/middleware/auth';
import { requireRole, requireWrite, requireOwnerOrAdmin } from '../src/middleware/rbac';

const user = (role: any) => ({ id: 'u1', name: 'Test', email: 't@example.in', role, organizationId: 'org-123' });
function run(mw: any, req: any): Promise<any> {
  return new Promise((resolve) => mw(req, {}, (err: any) => resolve(err || null)));
}
describe('auth tokens', () => {
  it('issues and verifies a JWT carrying org + role', () => {
    const token = signToken(user('business_owner'));
    const decoded = verifyToken(token);
    expect(decoded).toMatchObject({ id: 'u1', role: 'business_owner', organizationId: 'org-123' });
  });
  it('rejects tampered tokens', () => {
    const token = signToken(user('viewer'));
    expect(() => verifyToken(token.slice(0, -3) + 'abc')).toThrow();
  });
  it('orgFilter always scopes to the JWT organization', () => {
    expect(orgFilter({ user: user('viewer') } as any)).toEqual({ organizationId: 'org-123' });
    expect(() => orgFilter({} as any)).toThrow();
  });
});
describe('RBAC middleware', () => {
  it('viewer is read-only', async () => {
    expect(await run(requireWrite, { user: user('viewer'), method: 'GET' })).toBeNull();
    const err = await run(requireWrite, { user: user('viewer'), method: 'POST' });
    expect(err.status).toBe(403);
    expect(await run(requireWrite, { user: user('business_analyst'), method: 'POST' })).toBeNull();
  });
  it('analyst and viewer cannot manage team/settings; owner/admin can', async () => {
    expect((await run(requireOwnerOrAdmin, { user: user('business_analyst') })).status).toBe(403);
    expect((await run(requireOwnerOrAdmin, { user: user('viewer') })).status).toBe(403);
    expect(await run(requireOwnerOrAdmin, { user: user('business_owner') })).toBeNull();
    expect(await run(requireOwnerOrAdmin, { user: user('super_admin') })).toBeNull();
  });
  it('requireRole enforces the exact role set', async () => {
    const mw = requireRole('super_admin');
    expect((await run(mw, { user: user('business_owner') })).status).toBe(403);
    expect(await run(mw, { user: user('super_admin') })).toBeNull();
  });
});
