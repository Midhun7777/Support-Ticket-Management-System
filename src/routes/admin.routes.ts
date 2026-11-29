import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { requireAdmin, requireAuth } from '../auth/middleware';
import { validate } from '../validation/validate';
import { parsePagination } from '../utils/pagination';
import { adminUpdateTicketSchema, ticketQuerySchema } from '../validation/schemas';
import type { ActivityService } from '../services/ActivityService';
import type { TicketService } from '../services/TicketService';
import type { EventType, TicketQuery } from '../types';

export function adminRoutes(ticketService: TicketService, activityService: ActivityService): Router {
  const router = Router();
  router.use(requireAuth, requireAdmin);

  // View all tickets + filter by status/priority + sort + paginate
  router.get(
    '/tickets',
    validate(ticketQuerySchema, 'query'),
    asyncHandler(async (req, res) => {
      const query = req.query as unknown as TicketQuery & { q?: string };
      const normalized: TicketQuery = {
        ...query,
        search: (query.search ?? query.q) as string | undefined,
      };
      const result = await ticketService.listTickets(req.user!, normalized);
      res.status(200).json({ success: true, data: result.data, pagination: result.pagination });
    }),
  );

  // Update status / priority / assignment (admin only)
  router.patch(
    '/tickets/:id',
    validate(adminUpdateTicketSchema),
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.adminUpdateTicket(req.user!, req.params.id, req.body);
      res.status(200).json({ success: true, data: ticket });
    }),
  );

  router.put(
    '/tickets/:id',
    validate(adminUpdateTicketSchema),
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.adminUpdateTicket(req.user!, req.params.id, req.body);
      res.status(200).json({ success: true, data: ticket });
    }),
  );

  // Dashboard statistics
  router.get(
    '/stats',
    asyncHandler(async (_req, res) => {
      const stats = await ticketService.getStats();
      res.status(200).json({ success: true, data: stats });
    }),
  );

  // Activity log (event-driven audit trail)
  router.get(
    '/activity',
    asyncHandler(async (req, res) => {
      const { page, limit } = parsePagination(req.query as Record<string, unknown>);
      const eventType = req.query.eventType as EventType | undefined;
      const ticketId = req.query.ticketId as string | undefined;
      const actorId = req.query.actorId as string | undefined;
      const result = await activityService.list({ page, limit, eventType, ticketId, actorId });
      res.status(200).json({ success: true, data: result.data, pagination: result.pagination });
    }),
  );

  return router;
}
