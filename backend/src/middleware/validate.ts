import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
export const validateBody = (schema: ZodSchema) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    const r = schema.safeParse(req.body);
    if (!r.success) return next(r.error);
    req.body = r.data; next();
  };
