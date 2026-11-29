import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { requireAuth } from '../auth/middleware';
import { validate } from '../validation/validate';
import {
  createCommentSchema,
  createTicketSchema,
  ticketQuerySchema,
  updateTicketSchema,
} from '../validation/schemas';
import type { CommentService } from '../services/CommentService';
import type { TicketService } from '../services/TicketService';
import type { TicketQuery } from '../types';

export function ticketRoutes(ticketService: TicketService, commentService: CommentService): Router {
  const router = Router();
  router.use(requireAuth);

  // Create ticket
  router.post(
    '/',
    validate(createTicketSchema),
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.createTicket(req.user!, req.body);
      res.status(201).json({ success: true, data: ticket });
    }),
  );

  // List my tickets (users) / all tickets (admins) with filters + pagination
  router.get(
    '/',
    validate(ticketQuerySchema, 'query'),
    asyncHandler(async (req, res) => {
      const query = normalizeTicketQuery(req.query as unknown as Record<string, unknown>);
      const result = await ticketService.listTickets(req.user!, query);
      res.status(200).json({ success: true, data: result.data, pagination: result.pagination });
    }),
  );

  // Ticket detail
  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.getTicket(req.user!, req.params.id);
      res.status(200).json({ success: true, data: ticket });
    }),
  );

  // Edit own ticket (content)
  router.patch(
    '/:id',
    validate(updateTicketSchema),
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.updateTicket(req.user!, req.params.id, req.body);
      res.status(200).json({ success: true, data: ticket });
    }),
  );

  router.put(
    '/:id',
    validate(updateTicketSchema),
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.updateTicket(req.user!, req.params.id, req.body);
      res.status(200).json({ success: true, data: ticket });
    }),
  );

  // Delete own ticket
  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      await ticketService.deleteTicket(req.user!, req.params.id);
      res.status(200).json({ success: true, data: { id: req.params.id, deleted: true } });
    }),
  );

  // Comments
  router.post(
    '/:id/comments',
    validate(createCommentSchema),
    asyncHandler(async (req, res) => {
      const comment = await commentService.addComment(req.user!, req.params.id, req.body.body);
      res.status(201).json({ success: true, data: comment });
    }),
  );

  router.get(
    '/:id/comments',
    asyncHandler(async (req, res) => {
      const comments = await commentService.listComments(req.user!, req.params.id);
      res.status(200).json({ success: true, data: comments });
    }),
  );

  return router;
}

function normalizeTicketQuery(raw: Record<string, unknown>): TicketQuery {
  const q = raw as Partial<TicketQuery> & { q?: string };
  return {
    status: q.status,
    priority: q.priority,
    category: q.category,
    createdBy: q.createdBy,
    assignedTo: q.assignedTo,
    search: (q.search ?? q.q) as string | undefined,
    page: Number(q.page ?? 1),
    limit: Number(q.limit ?? 20),
    sortBy: (q.sortBy ?? 'createdAt') as TicketQuery['sortBy'],
    sortOrder: (q.sortOrder ?? 'desc') as TicketQuery['sortOrder'],
  };
}
