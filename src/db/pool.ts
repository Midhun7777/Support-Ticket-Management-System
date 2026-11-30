import { Pool } from 'pg';
import { config } from '../config/env';
import type { Db, QueryResult } from './Db';

/** Create a PostgreSQL connection pool from environment configuration. */
export function createPool(): Pool {
  const url = config.databaseUrl;

  // 1. Explicit override via DATABASE_SSL
  if (process.env.DATABASE_SSL === 'false') {
    return new Pool({ connectionString: url, max: config.pgPoolMax });
  }
  if (process.env.DATABASE_SSL === 'true') {
    return new Pool({
      connectionString: url,
      max: config.pgPoolMax,
      ssl: { rejectUnauthorized: false },
    });
  }

  // 2. Auto-detect: Render internal database hostnames (dpg-*) and local containers
  // do not support SSL. External cloud hosts (render.com, neon.tech, supabase) require SSL.
  const isInternal = /@dpg-[^.]+(\/|:|$)|@localhost|@127\.|@db:|\.internal/i.test(url);
  const isExternalSsl = /\.render\.com|\.neon\.tech|\.supabase\.co|sslmode=require/i.test(url);
  const useSsl = isExternalSsl && !isInternal;

  return new Pool({
    connectionString: url,
    max: config.pgPoolMax,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });
}

/** Adapt any `pg`-style pool/client to our minimal `Db` interface. */
export function asDb(pool: { query: (text: string, params?: unknown[]) => Promise<unknown> }): Db {
  return {
    async query(text: string, params?: unknown[]): Promise<QueryResult> {
      const result = (await pool.query(text, params)) as {
        rows: Array<Record<string, unknown>>;
        rowCount?: number | null;
      };
      return { rows: result.rows ?? [], rowCount: result.rowCount ?? null };
    },
  };
}
