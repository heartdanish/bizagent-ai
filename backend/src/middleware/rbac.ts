import { Request, Response, NextFunction } from 'express';
import { forbidden, unauthorized } from '../utils/errors';
import type { Role } from '../models/base';

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden(`Role ${req.user.role} cannot perform this action`));
    next();
  };
}
export const requireOwnerOrAdmin = requireRole('super_admin', 'business_owner');
/** Viewer is read-only: blocks mutating methods. Analyst may write data but team/settings routes use requireOwnerOrAdmin. */
export function requireWrite(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) return next(unauthorized());
  if (req.user.role === 'viewer' && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next(forbidden('Viewer role is read-only'));
  }
  next();
}
