import type {
  ActivityLog,
  Comment,
  EventType,
  Notification,
  NotificationType,
  Paginated,
  Pagination,
  Role,
  Ticket,
  TicketCategory,
  TicketFilters,
  TicketPriority,
  TicketQuery,
  TicketStats,
  TicketStatus,
  TicketWithMeta,
  User,
} from '../types';

export interface CreateUserInput {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

export interface CreateTicketInput {
  id: string;
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status?: TicketStatus;
  createdBy: string;
  assignedTo?: string | null;
}

export interface TicketPatch {
  title?: string;
  description?: string;
  category?: TicketCategory;
  priority?: TicketPriority;
  status?: TicketStatus;
  assignedTo?: string | null;
  resolvedAt?: string | null;
}

export interface CreateCommentInput {
  id: string;
  ticketId: string;
  authorId: string;
  authorRole: Role;
  body: string;
}

export interface InsertActivityInput {
  id: string;
  eventType: EventType;
  ticketId: string | null;
  actorId: string | null;
  actorRole: Role | null;
  summary: string;
  metadata: Record<string, unknown>;
}

export interface ActivityQuery extends Pagination {
  eventType?: EventType;
  ticketId?: string;
  actorId?: string;
}

export interface CreateNotificationInput {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  ticketId: string | null;
}

/**
 * Data-access contract. The application depends on this abstraction, not on a
 * concrete database. `PostgresRepository` is the production implementation;
 * tests can supply a fake/in-memory implementation.
 */
export interface Repository {
  // Users
  createUser(input: CreateUserInput): Promise<User>;
  findUserById(id: string): Promise<User | null>;
  findUserByEmail(email: string): Promise<User | null>;
  findAdmins(): Promise<User[]>;

  // Tickets
  createTicket(input: CreateTicketInput): Promise<Ticket>;
  findTicketById(id: string): Promise<Ticket | null>;
  findTicketWithMetaById(id: string): Promise<TicketWithMeta | null>;
  listTickets(query: TicketQuery): Promise<Paginated<TicketWithMeta>>;
  countTickets(filters: TicketFilters): Promise<number>;
  updateTicket(id: string, patch: TicketPatch): Promise<Ticket | null>;
  deleteTicket(id: string): Promise<boolean>;
  getTicketStats(): Promise<TicketStats>;

  // Comments
  createComment(input: CreateCommentInput): Promise<Comment>;
  listCommentsByTicket(ticketId: string): Promise<Comment[]>;
  countCommentsByTicket(ticketId: string): Promise<number>;

  // Activity log
  insertActivity(input: InsertActivityInput): Promise<ActivityLog>;
  listActivity(query: ActivityQuery): Promise<Paginated<ActivityLog>>;

  // Notifications
  createNotification(input: CreateNotificationInput): Promise<Notification>;
  listNotifications(
    userId: string,
    pagination: Pagination,
    unreadOnly: boolean,
  ): Promise<Paginated<Notification>>;
  countUnreadNotifications(userId: string): Promise<number>;
  markNotificationRead(userId: string, id: string): Promise<boolean>;
  markAllNotificationsRead(userId: string): Promise<number>;
}
