import jwt, { type JwtPayload, type SignOptions } from 'jsonwebtoken';
import { config } from '../config/env';
import type { AuthUser, Role } from '../types';

export interface JwtClaims extends JwtPayload {
  sub: string;
  email: string;
  role: Role;
}

/** Sign a JWT access token for the given user. */
export function signAccessToken(user: AuthUser): string {
  const claims: JwtClaims = {
    sub: user.id,
    email: user.email,
    role: user.role,
  };
  const options: SignOptions = { expiresIn: config.jwt.expiresIn as SignOptions['expiresIn'] };
  return jwt.sign(claims, config.jwt.secret, options);
}

/** Verify and decode a JWT access token. Throws if invalid/expired. */
export function verifyAccessToken(token: string): JwtClaims {
  return jwt.verify(token, config.jwt.secret) as JwtClaims;
}
