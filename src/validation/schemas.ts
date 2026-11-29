import { z } from 'zod';
import { TICKET_CATEGORIES } from '../types';

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  email: z.string().trim().toLowerCase().email('A valid email is required').max(254),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long')
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[a-z]/, 'Password must contain a lowercase letter')
    .regex(/[0-9]/, 'Password must contain a number'),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('A valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

// ---------------------------------------------------------------------------
// Tickets
// ---------------------------------------------------------------------------

export const ticketStatusSchema = z.enum(['open', 'in_progress', 'resolved', 'closed']);
export const ticketPrioritySchema = z.enum(['low', 'medium', 'high', 'urgent']);
export const ticketCategorySchema = z.enum(TICKET_CATEGORIES);

export const createTicketSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(200),
  description: z.string().trim().min(1, 'Description is required').max(5000),
  category: ticketCategorySchema.default('general'),
  priority: ticketPrioritySchema.default('medium'),
});

export const updateTicketSchema = z
  .object({
    title: z.string().trim().min(3).max(200).optional(),
    description: z.string().trim().min(1).max(5000).optional(),
    category: ticketCategorySchema.optional(),
    priority: ticketPrioritySchema.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'No updatable fields provided' });

/** Admin-only status/priority update. */
export const adminUpdateTicketSchema = z
  .object({
    status: ticketStatusSchema.optional(),
    priority: ticketPrioritySchema.optional(),
    assignedTo: z.string().uuid().nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'No updatable fields provided' });

// ---------------------------------------------------------------------------
// Ticket listing / filtering
// ---------------------------------------------------------------------------

export const sortFieldSchema = z.enum(['createdAt', 'updatedAt', 'priority', 'status', 'title']);
export const sortOrderSchema = z.enum(['asc', 'desc']);

/**
 * Treat blank query params (`?status=`, `?search=`, `?createdBy=`) as
 * "not provided" instead of a validation error, so filtering is forgiving.
 */
const emptyToUndefined = (value: unknown): unknown =>
  value === null || value === undefined || value === '' ? undefined : value;

const optionalEnum = <T extends z.ZodTypeAny>(schema: T) => z.preprocess(emptyToUndefined, schema.optional());

export const ticketQuerySchema = z.object({
  status: optionalEnum(ticketStatusSchema),
  priority: optionalEnum(ticketPrioritySchema),
  category: optionalEnum(ticketCategorySchema),
  createdBy: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  assignedTo: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  search: z.preprocess(emptyToUndefined, z.string().trim().max(200).optional()),
  q: z.preprocess(emptyToUndefined, z.string().trim().max(200).optional()),
  page: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(100).default(20)),
  sortBy: z.preprocess(emptyToUndefined, sortFieldSchema.default('createdAt')),
  sortOrder: z.preprocess(emptyToUndefined, sortOrderSchema.default('desc')),
});

// ---------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------

export const createCommentSchema = z.object({
  body: z.string().trim().min(1, 'Comment body is required').max(2000),
});

// ---------------------------------------------------------------------------
// Pagination for admin lists
// ---------------------------------------------------------------------------

export const paginationSchema = z.object({
  page: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(100).default(20)),
});

// ---------------------------------------------------------------------------
// Inferred types
// ---------------------------------------------------------------------------

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type UpdateTicketInput = z.infer<typeof updateTicketSchema>;
export type AdminUpdateTicketInput = z.infer<typeof adminUpdateTicketSchema>;
export type TicketQueryInput = z.infer<typeof ticketQuerySchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
