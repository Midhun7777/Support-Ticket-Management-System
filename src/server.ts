import { config } from './config/env';
import { createApp } from './app';
import { createPool, asDb } from './db/pool';
import { PostgresRepository } from './repositories/PostgresRepository';

async function main(): Promise<void> {
  const pool = createPool();
  const repo = new PostgresRepository(asDb(pool));
  const app = createApp({ repo });

  const server = app.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(`Support Ticket API listening on http://localhost:${config.port} (env=${config.env})`);
  });

  // Graceful shutdown.
  const shutdown = async (signal: string): Promise<void> => {
    // eslint-disable-next-line no-console
    console.log(`\n${signal} received, shutting down...`);
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
    // Force exit if not closed in time.
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Failed to start server', err);
  process.exit(1);
});
