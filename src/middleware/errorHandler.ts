import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';

export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

/** Consistent JSON error responses. */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  // Zod errors that slipped through (e.g. thrown manually).
  if (isZodError(err)) {
    const details = err.issues.map((i) => ({ field: i.path.join('.') || '(root)', message: i.message }));
    send(res, 422, { code: 'UNPROCESSABLE_ENTITY', message: 'Validation failed', details });
    return;
  }

  if (err instanceof AppError) {
    send(res, err.statusCode, {
      code: err.code,
      message: err.expose ? err.message : 'Internal server error',
      details: err.expose ? err.details : undefined,
    });
    return;
  }

  // Postgres unique-violation -> 409
  if (isPgUniqueViolation(err)) {
    send(res, 409, { code: 'CONFLICT', message: 'A resource with this value already exists' });
    return;
  }
  // Postgres FK violation -> 400
  if (isPgForeignKeyViolation(err)) {
    send(res, 400, { code: 'BAD_REQUEST', message: 'Referenced resource does not exist' });
    return;
  }

  // Unknown error: log, don't leak internals unless in debug/dev or error message is informative.
  // eslint-disable-next-line no-console
  console.error('[error]', err);
  const errMsg = err instanceof Error ? err.message : 'Internal server error';
  const errRecord = err && typeof err === 'object' ? (err as Record<string, unknown>) : null;
  send(res, 500, {
    code: 'INTERNAL_ERROR',
    message: errMsg,
    details: errRecord ? { name: errRecord.name, code: errRecord.code } : undefined,
  });
}

function send(res: Response, status: number, error: { code: string; message: string; details?: unknown }): void {
  const body: ErrorResponse = { success: false, error };
  if (body.error.details === undefined) delete body.error.details;
  res.status(status).json(body);
}

function isZodError(err: unknown): err is { issues: Array<{ path: (string | number)[]; message: string }> } {
  return typeof err === 'object' && err !== null && (err as { name?: string }).name === 'ZodError' && Array.isArray((err as { issues?: unknown }).issues);
}

function isPgUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
}

function isPgForeignKeyViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23503';
}
