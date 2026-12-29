import { Request, Response, NextFunction } from 'express';
import { AuditLog } from '../models/ReportAudit';
/** Records mutating authenticated requests; never logs bodies (may contain secrets). */
export function audit(req: Request, res: Response, next: NextFunction): void {
  res.on('finish', () => {
    if (!req.user || ['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
    AuditLog.create({
      organizationId: req.user.organizationId, userId: req.user.id,
      action: `${req.method} ${req.baseUrl}${req.path}`, method: req.method,
      path: req.originalUrl.split('?')[0], statusCode: res.statusCode, ip: req.ip,
    }).catch(() => undefined);
  });
  next();
}
