import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from '../errors/AppError';
import type { AuthUser, Role } from '../types';
import { verifyAccessToken } from './jwt';

// Augment Express' Request with the authenticated user.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

function extractToken(req: Request): string | null {
  const header = req.header('authorization');
  if (header) {
    const [scheme, value] = header.split(' ');
    if (scheme?.toLowerCase() === 'bearer' && value) return value.trim();
    // Also allow raw token without scheme.
    if (!value && scheme) return scheme.trim();
  }
  const queryToken = typeof req.query.token === 'string' ? req.query.token : null;
  return queryToken;
}

/** Require a valid JWT. Populates `req.user`. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  try {
    const token = extractToken(req);
    if (!token) throw AppError.unauthorized('Missing bearer token');
    const claims = verifyAccessToken(token);
    if (!claims.sub) throw AppError.unauthorized('Invalid token');
    req.user = { id: claims.sub, email: claims.email, role: claims.role };
    next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(AppError.unauthorized('Invalid or expired token'));
  }
};

/** Optionally populate `req.user` if a valid token is present; never rejects. */
export const optionalAuth: RequestHandler = (req, _res, next) => {
  try {
    const token = extractToken(req);
    if (token) {
      const claims = verifyAccessToken(token);
      if (claims.sub) req.user = { id: claims.sub, email: claims.email, role: claims.role };
    }
  } catch {
    // ignore invalid tokens for optional auth
  }
  next();
};

/** Require the authenticated user to have one of the given roles. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(AppError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(AppError.forbidden(`Requires role: ${roles.join(' or ')}`));
    }
    next();
  };
}

/** Convenience: require admin role. */
export const requireAdmin: RequestHandler = requireRole('admin');
