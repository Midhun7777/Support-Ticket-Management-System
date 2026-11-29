import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { requireAuth } from '../auth/middleware';
import { parsePagination } from '../utils/pagination';
import type { NotificationService } from '../services/NotificationService';

export function notificationRoutes(notificationService: NotificationService): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const pagination = parsePagination(req.query as Record<string, unknown>);
      const unreadOnly = req.query.unreadOnly === 'true' || req.query.unreadOnly === '1';
      const result = await notificationService.list(req.user!.id, pagination, unreadOnly);
      res.status(200).json({ success: true, data: result.data, pagination: result.pagination });
    }),
  );

  router.get(
    '/unread-count',
    asyncHandler(async (req, res) => {
      const count = await notificationService.unreadCount(req.user!.id);
      res.status(200).json({ success: true, data: { count } });
    }),
  );

  router.patch(
    '/:id/read',
    asyncHandler(async (req, res) => {
      await notificationService.markRead(req.user!.id, req.params.id);
      res.status(200).json({ success: true, data: { id: req.params.id, read: true } });
    }),
  );

  router.post(
    '/read-all',
    asyncHandler(async (req, res) => {
      const updated = await notificationService.markAllRead(req.user!.id);
      res.status(200).json({ success: true, data: { updated } });
    }),
  );

  return router;
}
