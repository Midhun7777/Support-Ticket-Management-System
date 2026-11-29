/**
 * Vercel serverless entry point.
 * Vercel routes all /api/* requests here (see vercel.json builds + rewrites).
 * @vercel/node compiles this TypeScript file directly — no separate `tsc` step needed.
 *
 * REQUIRED environment variables in Vercel project settings:
 *   DATABASE_URL  — postgres connection string (from Vercel Postgres, Neon, Supabase, etc.)
 *   JWT_SECRET    — strong random string ≥16 chars  (openssl rand -hex 32)
 *   NODE_ENV      — production
 *   CORS_ORIGIN   — your Vercel frontend URL (or * for open)
 */
import type { Request, Response } from 'express';
import { createApp } from '../src/app';
import { createPool, asDb } from '../src/db/pool';
import { PostgresRepository } from '../src/repositories/PostgresRepository';

// Lazily initialise once per warm Lambda instance.
let _handler: ReturnType<typeof createApp> | null = null;

function getHandler() {
  if (_handler) return _handler;
  const pool = createPool();
  const repo = new PostgresRepository(asDb(pool));
  _handler = createApp({ repo });
  return _handler;
}

export default async function handler(req: Request, res: Response) {
  try {
    const app = getHandler();
    app(req, res);
  } catch (err) {
    console.error('[vercel] handler init error:', err);
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message:
          process.env.NODE_ENV === 'production'
            ? 'Server misconfiguration — ensure DATABASE_URL and JWT_SECRET are set in Vercel project settings.'
            : err instanceof Error
              ? err.message
              : 'Internal server error',
      },
    });
  }
}
