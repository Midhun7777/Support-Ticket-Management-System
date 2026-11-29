import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { z, ZodError, type ZodSchema } from 'zod';
import { AppError } from '../errors/AppError';

type Source = 'body' | 'query' | 'params';

/**
 * Validate `req[source]` against a zod schema. On success, replace
 * `req[source]` with the parsed/coerced value; on failure, forward a 422.
 */
export function validate(schema: ZodSchema, source: Source = 'body'): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      return next(toAppError(result.error));
    }
    // Express types req.query as readonly; assign via cast.
    (req as Request & Record<Source, unknown>)[source] = result.data;
    next();
  };
}

export function toAppError(error: ZodError): AppError {
  const details = error.issues.map((issue) => ({
    field: issue.path.join('.') || '(root)',
    message: issue.message,
    code: issue.code,
  }));
  return AppError.unprocessable('Validation failed', details);
}

// Re-export zod for convenience.
export { z };
