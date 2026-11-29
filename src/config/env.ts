import 'dotenv/config';

function asInt(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') return fallback;
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

const NODE_ENV = process.env.NODE_ENV ?? 'development';
const isProduction = NODE_ENV === 'production';

const JWT_SECRET =
  process.env.JWT_SECRET ?? (isProduction ? '' : 'dev-secret-change-me');

if (isProduction && (!JWT_SECRET || JWT_SECRET.length < 16)) {
  throw new Error(
    '[env] JWT_SECRET must be set to a strong value (>= 16 chars) in production. ' +
    'Add it in your Vercel/Render project environment variables dashboard.',
  );
}

const DATABASE_URL_VALUE =
  process.env.DATABASE_URL ??
  `postgresql://${process.env.PGUSER ?? 'postgres'}:${process.env.PGPASSWORD ?? 'postgres'}@${process.env.PGHOST ?? 'localhost'}:${asInt(process.env.PGPORT, 5432)}/${process.env.PGDATABASE ?? 'support_tickets'}`;

if (isProduction && !process.env.DATABASE_URL && !process.env.PGHOST) {
  throw new Error(
    '[env] DATABASE_URL (or PG* vars) must be set in production. ' +
    'Add a Postgres connection string in your Vercel/Render environment variables.',
  );
}

function parseCorsOrigin(raw: string | undefined): string[] | '*' {
  if (!raw || raw.trim() === '' || raw.trim() === '*') return '*';
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export const config = {
  env: NODE_ENV,
  isProduction,
  port: asInt(process.env.PORT, 4000),
  appUrl: process.env.APP_URL ?? `http://localhost:${asInt(process.env.PORT, 4000)}`,
  corsOrigin: parseCorsOrigin(process.env.CORS_ORIGIN),
  jwt: {
    secret: JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN ?? '1d',
  },
  bcryptSaltRounds: asInt(process.env.BCRYPT_SALT_ROUNDS, 10),
  databaseUrl: DATABASE_URL_VALUE,
  pgPoolMax: asInt(process.env.PGPOOL_MAX, 10),
} as const;

export type AppConfig = typeof config;
