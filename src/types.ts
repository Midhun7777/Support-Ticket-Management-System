// ---------------------------------------------------------------------------
// Domain types shared across the application.
// ---------------------------------------------------------------------------

export type Role = 'user' | 'admin';

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';

/** Canonical ticket categories. Kept as a closed set for clean reporting. */
export const TICKET_CATEGORIES = [
  'general',
  'billing',
  'technical',
  'account',
  'feature_request',
  'other',
] as const;

export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: string;
  updatedAt: string;
}

/** Public-safe user representation (never expose passwordHash). */
export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
  updatedAt: string;
}

export interface Ticket {
  id: string;
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  createdBy: string;
  assignedTo: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

/** Ticket enriched with denormalised owner/assignee info + comment count. */
export interface TicketWithMeta extends Ticket {
  createdByName?: string | null;
  createdByEmail?: string | null;
  assignedToName?: string | null;
  commentCount?: number;
}

export interface Comment {
  id: string;
  ticketId: string;
  authorId: string;
  authorRole: Role;
  body: string;
  createdAt: string;
  updatedAt: string;
  authorName?: string | null;
  authorEmail?: string | null;
}

export type EventType =
  | 'TicketCreated'
  | 'TicketUpdated'
  | 'StatusChanged'
  | 'CommentAdded'
  | 'TicketResolved';

export interface ActivityLog {
  id: string;
  eventType: EventType;
  ticketId: string | null;
  actorId: string | null;
  actorRole: Role | null;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export type NotificationType =
  | 'ticket_created'
  | 'ticket_updated'
  | 'status_changed'
  | 'comment_added'
  | 'ticket_resolved';

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  ticketId: string | null;
  read: boolean;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Query shapes
// ---------------------------------------------------------------------------

export type SortField = 'createdAt' | 'updatedAt' | 'priority' | 'status' | 'title';
export type SortOrder = 'asc' | 'desc';

export interface TicketFilters {
  status?: TicketStatus;
  priority?: TicketPriority;
  category?: TicketCategory;
  createdBy?: string;
  assignedTo?: string;
  search?: string;
  /** Restrict to tickets created by this user. */
  ownerId?: string;
}

export interface Pagination {
  page: number;
  limit: number;
}

export interface TicketQuery extends TicketFilters, Pagination {
  sortBy: SortField;
  sortOrder: SortOrder;
}

export interface Paginated<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface TicketStats {
  total: number;
  open: number;
  inProgress: number;
  resolved: number;
  closed: number;
  byStatus: Record<TicketStatus, number>;
  byPriority: Record<TicketPriority, number>;
  byCategory: Record<string, number>;
  createdToday: number;
  resolvedToday: number;
  unresolved: number;
}

/** Shape attached to `req.user` after authentication. */
export interface AuthUser {
  id: string;
  email: string;
  role: Role;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
