export type Role = 'super_admin' | 'business_owner' | 'business_analyst' | 'viewer';
export interface User { id: string; name: string; email: string; role: Role; organizationId: string }
export interface Organization { id: string; name: string; industry?: string; currency?: string }
export interface AuthResponse { token: string; user: User; organization: Organization }
export type AnyRow = Record<string, any>;
