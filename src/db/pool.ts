import { Pool } from 'pg';
import { config } from '../config/env';
import type { Db, QueryResult } from './Db';

/** Create a PostgreSQL connection pool from environment configuration. */
export function createPool(): Pool {
  const needsSsl =
    process.env.DATABASE_SSL !== 'false' &&
    (process.env.DATABASE_SSL === 'true' || /\.render\.com[:/]/i.test(config.databaseUrl));

  return new Pool({
    connectionString: config.databaseUrl,
    max: config.pgPoolMax,
    ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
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
