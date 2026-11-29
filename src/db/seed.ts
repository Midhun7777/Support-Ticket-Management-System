import { Pool } from 'pg';
import { hashPassword } from '../auth/password';
import { config } from '../config/env';
import { newId } from '../utils/id';

/** Seed a default admin account (idempotent). */
async function seed(): Promise<void> {
  const pool = new Pool({ connectionString: config.databaseUrl });

  const name = process.env.SEED_ADMIN_NAME ?? 'Admin';
  const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com').toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345';

  try {
    const { rows } = await pool.query(`SELECT id FROM users WHERE email = $1`, [email]);
    if (rows.length > 0) {
      console.log(`Admin ${email} already exists; skipping.`);
      return;
    }

    const passwordHash = await hashPassword(password);
    await pool.query(
      `INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, 'admin')`,
      [newId(), name, email, passwordHash],
    );
    console.log(`Seeded admin user: ${email}`);
    console.log('IMPORTANT: change the default admin password after first login.');
  } finally {
    await pool.end();
  }
}

seed().catch((err) => {
  console.error('Seed failed', err);
  process.exit(1);
});
