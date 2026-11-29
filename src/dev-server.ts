import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { newDb } from 'pg-mem';
import { createApp } from './app';
import { asDb } from './db/pool';
import { PostgresRepository } from './repositories/PostgresRepository';
import { hashPassword } from './auth/password';
import { newId } from './utils/id';
import { config } from './config/env';

/**
 * Local runner with an in-memory PostgreSQL (pg-mem). No external database or
 * Docker daemon required. NOT for production — use `npm run dev` + a real
 * PostgreSQL server (`npm run migrate` + `npm run seed`) for that.
 */
async function main(): Promise<void> {
  const db = newDb({ autoCreateForeignKeyIndices: true });
  db.public.many(readFileSync(join(process.cwd(), 'migrations', '001_init.sql'), 'utf8'));

  const { Pool } = db.adapters.createPg();
  const pool = new Pool();
  const repo = new PostgresRepository(
    asDb(pool as unknown as { query: (t: string, p?: unknown[]) => Promise<unknown> }),
  );

  // Seed an admin so you can log in immediately.
  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345';
  await repo.createUser({
    id: newId(),
    name: 'Admin',
    email: adminEmail,
    passwordHash: await hashPassword(adminPassword),
    role: 'admin',
  });

  const app = createApp({ repo });
  app.listen(config.port, () => {
    console.log(`\nSupport Ticket API (in-memory pg-mem) on http://localhost:${config.port}`);
    console.log(`API docs: http://localhost:${config.port}/`);
    console.log(`Seeded admin: ${adminEmail} / ${adminPassword}  (change in real use)`);
    console.log(`Frontend (separate): cd frontend && npm install && npm run dev -> http://localhost:5173\n`);
  });
}

main().catch((err) => {
  console.error('Failed to start in-memory dev server', err);
  process.exit(1);
});
