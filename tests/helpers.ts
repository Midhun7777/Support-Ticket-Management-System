import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { newDb } from 'pg-mem';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../src/app';
import { PostgresRepository } from '../src/repositories/PostgresRepository';
import { asDb } from '../src/db/pool';

const SCHEMA_SQL = readFileSync(join(process.cwd(), 'migrations', '001_init.sql'), 'utf8');

export interface TestApp {
  app: Express;
  repo: PostgresRepository;
}

/** Build an Express app backed by an in-memory pg-mem PostgreSQL instance. */
export async function makeTestApp(): Promise<TestApp> {
  const db = newDb({ autoCreateForeignKeyIndices: true });
  db.public.many(SCHEMA_SQL);
  const { Pool } = db.adapters.createPg();
  const pool = new Pool();
  const repo = new PostgresRepository(asDb(pool as unknown as { query: (t: string, p?: unknown[]) => Promise<unknown> }));
  const app = createApp({ repo });
  return { app, repo };
}

export const VALID_PASSWORD = 'Password123';

/** Register a regular user and return { token, user, email }. */
export async function registerUser(
  app: Express,
  overrides: { name?: string; email?: string; password?: string } = {},
): Promise<{ token: string; email: string; id: string }> {
  const email = overrides.email ?? `user-${Math.random().toString(36).slice(2)}@example.com`;
  const res = await request(app)
    .post('/api/auth/register')
    .send({
      name: overrides.name ?? 'Test User',
      email,
      password: overrides.password ?? VALID_PASSWORD,
    });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { token: res.body.data.token as string, email, id: res.body.data.user.id as string };
}

/** Create an admin user directly in the DB and return a login token. */
export async function createAdmin(
  app: Express,
  repo: PostgresRepository,
  overrides: { name?: string; email?: string; password?: string } = {},
): Promise<{ token: string; email: string; id: string }> {
  const { hashPassword } = await import('../src/auth/password');
  const { newId } = await import('../src/utils/id');
  const email = overrides.email ?? `admin-${Math.random().toString(36).slice(2)}@example.com`;
  const password = overrides.password ?? VALID_PASSWORD;
  const id = newId();
  await repo.createUser({
    id,
    name: overrides.name ?? 'Admin',
    email,
    passwordHash: await hashPassword(password),
    role: 'admin',
  });
  const res = await request(app).post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`admin login failed: ${res.status}`);
  return { token: res.body.data.token as string, email, id };
}
