import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { config } from '../config/env';

/**
 * Tiny forward-only migration runner. Applies any `migrations/*.sql` not yet
 * recorded in `schema_migrations`, in filename order.
 */
async function migrate(): Promise<void> {
  const pool = new Pool({ connectionString: config.databaseUrl });
  const migrationsDir = join(process.cwd(), 'migrations');

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    const files = readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    const { rows } = await pool.query<{ id: string }>(`SELECT id FROM schema_migrations`);
    const applied = new Set(rows.map((r) => r.id));

    for (const file of files) {
      if (applied.has(file)) {
        console.log(`= ${file} (already applied)`);
        continue;
      }
      const sql = readFileSync(join(migrationsDir, file), 'utf8');
      console.log(`+ applying ${file}`);
      await pool.query('BEGIN');
      try {
        await pool.query(sql);
        await pool.query(`INSERT INTO schema_migrations (id) VALUES ($1)`, [file]);
        await pool.query('COMMIT');
      } catch (err) {
        await pool.query('ROLLBACK');
        throw err;
      }
    }

    console.log('Migrations complete.');
  } finally {
    await pool.end();
  }
}

migrate().catch((err) => {
  console.error('Migration failed', err);
  process.exit(1);
});
