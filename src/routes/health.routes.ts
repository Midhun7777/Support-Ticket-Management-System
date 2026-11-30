import { Router } from 'express';
import type { Repository } from '../repositories/Repository';

export function healthRoutes(repo?: Repository): Router {
  const router = Router();
  router.get('/', async (_req, res) => {
    let dbStatus = 'ok';
    let dbError: string | null = null;
    let adminCount = 0;

    if (repo) {
      try {
        const admins = await repo.findAdmins();
        adminCount = admins.length;
      } catch (err) {
        dbStatus = 'error';
        dbError = err instanceof Error ? err.message : String(err);
      }
    }

    const isHealthy = dbStatus === 'ok';
    res.status(isHealthy ? 200 : 503).json({
      success: isHealthy,
      data: {
        status: isHealthy ? 'ok' : 'degraded',
        db: dbStatus,
        admins: adminCount,
        dbError: dbError ?? undefined,
        timestamp: new Date().toISOString(),
      },
    });
  });
  return router;
}
