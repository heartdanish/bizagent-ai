import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { unauthorized } from '../utils/errors';
import type { Role } from '../models/base';

export interface AuthUser { id: string; name: string; email: string; role: Role; organizationId: string }
// eslint-disable-next-line @typescript-eslint/no-namespace
declare global { namespace Express { interface Request { user?: AuthUser } } }

export function signToken(user: AuthUser): string {
  return jwt.sign({ sub: user.id, name: user.name, email: user.email, role: user.role, organizationId: user.organizationId },
    env.jwtSecret, { expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'] });
}
export function verifyToken(token: string): AuthUser {
  const p = jwt.verify(token, env.jwtSecret) as jwt.JwtPayload;
  return { id: String(p.sub), name: String(p.name || ''), email: String(p.email || ''),
    role: p.role as Role, organizationId: String(p.organizationId) };
}
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return next(unauthorized('Missing bearer token'));
  try { req.user = verifyToken(header.slice(7)); next(); }
  catch { next(unauthorized('Invalid or expired token')); }
}
/** Org isolation: every business query MUST spread this filter (organizationId comes only from the JWT). */
export function orgFilter(req: Request): { organizationId: string } {
  if (!req.user) throw unauthorized();
  return { organizationId: req.user.organizationId };
}
