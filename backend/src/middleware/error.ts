import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { ApiError } from '../utils/errors';
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ApiError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, ...(err.details !== undefined ? { details: err.details } : {}) } });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Validation failed', details: err.issues } });
    return;
  }
  const anyErr = err as { code?: number; name?: string; message?: string };
  if (anyErr?.code === 11000) { res.status(409).json({ error: { code: 'CONFLICT', message: 'Duplicate record' } }); return; }
  if (anyErr?.name === 'MulterError') { res.status(400).json({ error: { code: 'UPLOAD_ERROR', message: anyErr.message } }); return; }
  console.error(err);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
}
export const asyncHandler = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction): void => { fn(req, res, next).catch(next); };
