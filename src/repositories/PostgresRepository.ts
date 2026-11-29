import type { Db } from '../db/Db';
import type {
  ActivityLog,
  Comment,
  Notification,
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
import type {
  ActivityQuery,
  CreateCommentInput,
  CreateNotificationInput,
  CreateTicketInput,
  CreateUserInput,
  InsertActivityInput,
  Repository,
  TicketPatch,
} from './Repository';

// ---------------------------------------------------------------------------
// Row -> domain mapping
// ---------------------------------------------------------------------------

type Row = Record<string, unknown>;

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return new Date(value).toISOString();
  return new Date(0).toISOString();
}

function toIsoOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return toIso(value);
}

function num(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return Number.parseInt(value, 10) || 0;
  return 0;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : String(value ?? '');
}

function nullableStr(value: unknown): string | null {
  return value === null || value === undefined ? null : str(value);
}

function mapUser(row: Row): User {
  return {
    id: str(row.id),
    name: str(row.name),
    email: str(row.email),
    passwordHash: str(row.password_hash),
    role: (str(row.role) || 'user') as Role,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapTicket(row: Row): Ticket {
  return {
    id: str(row.id),
    title: str(row.title),
    description: str(row.description),
    category: (str(row.category) || 'general') as TicketCategory,
    priority: (str(row.priority) || 'medium') as TicketPriority,
    status: (str(row.status) || 'open') as TicketStatus,
    createdBy: str(row.created_by),
    assignedTo: nullableStr(row.assigned_to),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    resolvedAt: toIsoOrNull(row.resolved_at),
  };
}

function mapTicketWithMeta(row: Row): TicketWithMeta {
  return {
    ...mapTicket(row),
    createdByName: nullableStr(row.created_by_name),
    createdByEmail: nullableStr(row.created_by_email),
    assignedToName: nullableStr(row.assigned_to_name),
    commentCount: num(row.comment_count),
  };
}

function mapComment(row: Row): Comment {
  return {
    id: str(row.id),
    ticketId: str(row.ticket_id),
    authorId: str(row.author_id),
    authorRole: (str(row.author_role) || 'user') as Role,
    body: str(row.body),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    authorName: nullableStr(row.author_name),
    authorEmail: nullableStr(row.author_email),
  };
}

function mapActivity(row: Row): ActivityLog {
  let metadata: Record<string, unknown> = {};
  const raw = row.metadata;
  try {
    metadata = typeof raw === 'string' ? JSON.parse(raw) : (raw as Record<string, unknown>) ?? {};
  } catch {
    metadata = {};
  }
  return {
    id: str(row.id),
    eventType: str(row.event_type) as ActivityLog['eventType'],
    ticketId: nullableStr(row.ticket_id),
    actorId: nullableStr(row.actor_id),
    actorRole: nullableStr(row.actor_role) as Role | null,
    summary: str(row.summary),
    metadata,
    createdAt: toIso(row.created_at),
  };
}

function mapNotification(row: Row): Notification {
  return {
    id: str(row.id),
    userId: str(row.user_id),
    type: str(row.type) as Notification['type'],
    title: str(row.title),
    body: str(row.body),
    ticketId: nullableStr(row.ticket_id),
    read: row.read === true || row.read === 't' || row.read === 'true',
    createdAt: toIso(row.created_at),
  };
}

// ---------------------------------------------------------------------------
// Sorting
// ---------------------------------------------------------------------------

const SORT_COLUMN: Record<TicketQuery['sortBy'], string> = {
  createdAt: 't.created_at',
  updatedAt: 't.updated_at',
  priority: 't.priority',
  status: 't.status',
  title: 't.title',
};

function priorityRank(col: string): string {
  return `CASE ${col} WHEN 'urgent' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 WHEN 'low' THEN 1 ELSE 0 END`;
}

function statusRank(col: string): string {
  return `CASE ${col} WHEN 'open' THEN 1 WHEN 'in_progress' THEN 2 WHEN 'resolved' THEN 3 WHEN 'closed' THEN 4 ELSE 0 END`;
}

function orderBy(sortBy: TicketQuery['sortBy'], sortOrder: 'asc' | 'desc'): string {
  const dir = sortOrder === 'asc' ? 'ASC' : 'DESC';
  const col = SORT_COLUMN[sortBy];
  if (sortBy === 'priority') return `${priorityRank(col)} ${dir}, t.created_at DESC`;
  if (sortBy === 'status') return `${statusRank(col)} ${dir}, t.created_at DESC`;
  if (sortBy === 'title') return `LOWER(${col}) ${dir}, t.created_at DESC`;
  return `${col} ${dir}, t.id ASC`;
}

// ---------------------------------------------------------------------------
// Filtering
// ---------------------------------------------------------------------------

function buildTicketWhere(filters: TicketFilters, startIndex = 1): { sql: string; params: unknown[] } {
  const clauses: string[] = [];
  const params: unknown[] = [];
  let i = startIndex;

  if (filters.status) {
    clauses.push(`t.status = $${i++}`);
    params.push(filters.status);
  }
  if (filters.priority) {
    clauses.push(`t.priority = $${i++}`);
    params.push(filters.priority);
  }
  if (filters.category) {
    clauses.push(`t.category = $${i++}`);
    params.push(filters.category);
  }
  if (filters.createdBy) {
    clauses.push(`t.created_by = $${i++}`);
    params.push(filters.createdBy);
  }
  if (filters.assignedTo) {
    clauses.push(`t.assigned_to = $${i++}`);
    params.push(filters.assignedTo);
  }
  if (filters.ownerId) {
    clauses.push(`t.created_by = $${i++}`);
    params.push(filters.ownerId);
  }
  if (filters.search) {
    clauses.push(`(t.title ILIKE $${i} OR t.description ILIKE $${i})`);
    params.push(`%${filters.search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`);
    i++;
  }

  const sql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return { sql, params };
}

const TICKET_META_SELECT = `
  SELECT t.*,
    u.name AS created_by_name,
    u.email AS created_by_email,
    a.name AS assigned_to_name,
    COALESCE(cc.comment_count, 0)::int AS comment_count
  FROM tickets t
  LEFT JOIN users u ON u.id = t.created_by
  LEFT JOIN users a ON a.id = t.assigned_to
  LEFT JOIN (
    SELECT ticket_id, COUNT(*)::int AS comment_count
    FROM comments
    GROUP BY ticket_id
  ) cc ON cc.ticket_id = t.id
`;

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

export class PostgresRepository implements Repository {
  constructor(private readonly db: Db) {}

  // Users ------------------------------------------------------------------

  async createUser(input: CreateUserInput): Promise<User> {
    const { rows } = await this.db.query(
      `INSERT INTO users (id, name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [input.id, input.name, input.email.toLowerCase(), input.passwordHash, input.role],
    );
    return mapUser(rows[0]);
  }

  async findUserById(id: string): Promise<User | null> {
    const { rows } = await this.db.query(`SELECT * FROM users WHERE id = $1`, [id]);
    return rows[0] ? mapUser(rows[0]) : null;
  }

  async findUserByEmail(email: string): Promise<User | null> {
    const { rows } = await this.db.query(`SELECT * FROM users WHERE email = $1`, [
      email.toLowerCase(),
    ]);
    return rows[0] ? mapUser(rows[0]) : null;
  }

  async findAdmins(): Promise<User[]> {
    const { rows } = await this.db.query(`SELECT * FROM users WHERE role = 'admin'`);
    return rows.map(mapUser);
  }

  // Tickets ----------------------------------------------------------------

  async createTicket(input: CreateTicketInput): Promise<Ticket> {
    const { rows } = await this.db.query(
      `INSERT INTO tickets (id, title, description, category, priority, status, created_by, assigned_to)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        input.id,
        input.title,
        input.description,
        input.category,
        input.priority,
        input.status ?? 'open',
        input.createdBy,
        input.assignedTo ?? null,
      ],
    );
    return mapTicket(rows[0]);
  }

  async findTicketById(id: string): Promise<Ticket | null> {
    const { rows } = await this.db.query(`SELECT * FROM tickets WHERE id = $1`, [id]);
    return rows[0] ? mapTicket(rows[0]) : null;
  }

  async findTicketWithMetaById(id: string): Promise<TicketWithMeta | null> {
    const { rows } = await this.db.query(`${TICKET_META_SELECT} WHERE t.id = $1`, [id]);
    return rows[0] ? mapTicketWithMeta(rows[0]) : null;
  }

  async listTickets(query: TicketQuery): Promise<Paginated<TicketWithMeta>> {
    const filters: TicketFilters = {
      status: query.status,
      priority: query.priority,
      category: query.category,
      createdBy: query.createdBy,
      assignedTo: query.assignedTo,
      search: query.search,
      ownerId: query.ownerId,
    };
    const { sql: whereSql, params } = buildTicketWhere(filters, 1);

    const total = await this.countTickets(filters);

    const limit = query.limit;
    const offset = (query.page - 1) * limit;
    const limitParam = `$${params.length + 1}`;
    const offsetParam = `$${params.length + 2}`;

    const dataSql = `${TICKET_META_SELECT} ${whereSql}
      ORDER BY ${orderBy(query.sortBy, query.sortOrder)}
      LIMIT ${limitParam} OFFSET ${offsetParam}`;

    const { rows } = await this.db.query(dataSql, [...params, limit, offset]);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    return {
      data: rows.map(mapTicketWithMeta),
      pagination: {
        page: query.page,
        limit,
        total,
        totalPages,
        hasNext: query.page < totalPages,
        hasPrev: query.page > 1,
      },
    };
  }

  async countTickets(filters: TicketFilters): Promise<number> {
    const { sql, params } = buildTicketWhere(filters, 1);
    const { rows } = await this.db.query(
      `SELECT COUNT(*)::int AS n FROM tickets t ${sql}`,
      params,
    );
    return num(rows[0]?.n);
  }

  async updateTicket(id: string, patch: TicketPatch): Promise<Ticket | null> {
    const sets: string[] = [];
    const params: unknown[] = [];
    let i = 1;

    const assign = (column: string, value: unknown): void => {
      sets.push(`${column} = $${i++}`);
      params.push(value);
    };

    if (patch.title !== undefined) assign('title', patch.title);
    if (patch.description !== undefined) assign('description', patch.description);
    if (patch.category !== undefined) assign('category', patch.category);
    if (patch.priority !== undefined) assign('priority', patch.priority);
    if (patch.status !== undefined) assign('status', patch.status);
    if (patch.assignedTo !== undefined) assign('assigned_to', patch.assignedTo);
    if (patch.resolvedAt !== undefined) assign('resolved_at', patch.resolvedAt);

    // Always bump updated_at.
    assign('updated_at', new Date().toISOString());

    params.push(id);
    const { rows } = await this.db.query(
      `UPDATE tickets SET ${sets.join(', ')} WHERE id = $${i} RETURNING *`,
      params,
    );
    return rows[0] ? mapTicket(rows[0]) : null;
  }

  async deleteTicket(id: string): Promise<boolean> {
    const { rowCount } = await this.db.query(`DELETE FROM tickets WHERE id = $1`, [id]);
    return (rowCount ?? 0) > 0;
  }

  async getTicketStats(): Promise<TicketStats> {
    const { rows } = await this.db.query(
      `SELECT status, priority, category, created_at, resolved_at FROM tickets`,
    );

    const byStatus: Record<TicketStatus, number> = {
      open: 0,
      in_progress: 0,
      resolved: 0,
      closed: 0,
    };
    const byPriority: Record<TicketPriority, number> = { low: 0, medium: 0, high: 0, urgent: 0 };
    const byCategory: Record<string, number> = {};

    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();

    let createdToday = 0;
    let resolvedToday = 0;

    for (const row of rows) {
      const status = str(row.status) as TicketStatus;
      const priority = str(row.priority) as TicketPriority;
      const category = str(row.category) || 'general';
      if (status in byStatus) byStatus[status] += 1;
      if (priority in byPriority) byPriority[priority] += 1;
      byCategory[category] = (byCategory[category] ?? 0) + 1;

      if (toIso(row.created_at) && new Date(toIso(row.created_at)).getTime() >= todayMs) {
        createdToday += 1;
      }
      const resolvedAt = toIsoOrNull(row.resolved_at);
      if (resolvedAt && new Date(resolvedAt).getTime() >= todayMs) {
        resolvedToday += 1;
      }
    }

    const total = rows.length;
    const unresolved = byStatus.open + byStatus.in_progress;

    return {
      total,
      open: byStatus.open,
      inProgress: byStatus.in_progress,
      resolved: byStatus.resolved,
      closed: byStatus.closed,
      byStatus,
      byPriority,
      byCategory,
      createdToday,
      resolvedToday,
      unresolved,
    };
  }

  // Comments ---------------------------------------------------------------

  async createComment(input: CreateCommentInput): Promise<Comment> {
    const { rows } = await this.db.query(
      `INSERT INTO comments (id, ticket_id, author_id, author_role, body)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [input.id, input.ticketId, input.authorId, input.authorRole, input.body],
    );
    return mapComment(rows[0]);
  }

  async listCommentsByTicket(ticketId: string): Promise<Comment[]> {
    const { rows } = await this.db.query(
      `SELECT c.*, u.name AS author_name, u.email AS author_email
       FROM comments c
       LEFT JOIN users u ON u.id = c.author_id
       WHERE c.ticket_id = $1
       ORDER BY c.created_at ASC, c.id ASC`,
      [ticketId],
    );
    return rows.map(mapComment);
  }

  async countCommentsByTicket(ticketId: string): Promise<number> {
    const { rows } = await this.db.query(
      `SELECT COUNT(*)::int AS n FROM comments WHERE ticket_id = $1`,
      [ticketId],
    );
    return num(rows[0]?.n);
  }

  // Activity log -----------------------------------------------------------

  async insertActivity(input: InsertActivityInput): Promise<ActivityLog> {
    const { rows } = await this.db.query(
      `INSERT INTO activity_logs (id, event_type, ticket_id, actor_id, actor_role, summary, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        input.id,
        input.eventType,
        input.ticketId,
        input.actorId,
        input.actorRole,
        input.summary,
        JSON.stringify(input.metadata ?? {}),
      ],
    );
    return mapActivity(rows[0]);
  }

  async listActivity(query: ActivityQuery): Promise<Paginated<ActivityLog>> {
    const clauses: string[] = [];
    const params: unknown[] = [];
    let i = 1;
    if (query.eventType) {
      clauses.push(`event_type = $${i++}`);
      params.push(query.eventType);
    }
    if (query.ticketId) {
      clauses.push(`ticket_id = $${i++}`);
      params.push(query.ticketId);
    }
    if (query.actorId) {
      clauses.push(`actor_id = $${i++}`);
      params.push(query.actorId);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

    const countRes = await this.db.query(`SELECT COUNT(*)::int AS n FROM activity_logs ${where}`, params);
    const total = num(countRes.rows[0]?.n);

    const limit = query.limit;
    const offset = (query.page - 1) * limit;
    const dataRes = await this.db.query(
      `SELECT * FROM activity_logs ${where}
       ORDER BY created_at DESC, id ASC
       LIMIT $${i} OFFSET $${i + 1}`,
      [...params, limit, offset],
    );
    const totalPages = Math.max(1, Math.ceil(total / limit));

    return {
      data: dataRes.rows.map(mapActivity),
      pagination: {
        page: query.page,
        limit,
        total,
        totalPages,
        hasNext: query.page < totalPages,
        hasPrev: query.page > 1,
      },
    };
  }

  // Notifications ----------------------------------------------------------

  async createNotification(input: CreateNotificationInput): Promise<Notification> {
    const { rows } = await this.db.query(
      `INSERT INTO notifications (id, user_id, type, title, body, ticket_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [input.id, input.userId, input.type, input.title, input.body, input.ticketId],
    );
    return mapNotification(rows[0]);
  }

  async listNotifications(
    userId: string,
    pagination: Pagination,
    unreadOnly: boolean,
  ): Promise<Paginated<Notification>> {
    const where = unreadOnly ? `WHERE user_id = $1 AND read = false` : `WHERE user_id = $1`;

    const countRes = await this.db.query(`SELECT COUNT(*)::int AS n FROM notifications ${where}`, [userId]);
    const total = num(countRes.rows[0]?.n);

    const limit = pagination.limit;
    const offset = (pagination.page - 1) * limit;
    const dataRes = await this.db.query(
      `SELECT * FROM notifications ${where}
       ORDER BY created_at DESC, id ASC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset],
    );
    const totalPages = Math.max(1, Math.ceil(total / limit));

    return {
      data: dataRes.rows.map(mapNotification),
      pagination: {
        page: pagination.page,
        limit,
        total,
        totalPages,
        hasNext: pagination.page < totalPages,
        hasPrev: pagination.page > 1,
      },
    };
  }

  async countUnreadNotifications(userId: string): Promise<number> {
    const { rows } = await this.db.query(
      `SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1 AND read = false`,
      [userId],
    );
    return num(rows[0]?.n);
  }

  async markNotificationRead(userId: string, id: string): Promise<boolean> {
    const { rowCount } = await this.db.query(
      `UPDATE notifications SET read = true WHERE id = $1 AND user_id = $2`,
      [id, userId],
    );
    return (rowCount ?? 0) > 0;
  }

  async markAllNotificationsRead(userId: string): Promise<number> {
    const { rowCount } = await this.db.query(
      `UPDATE notifications SET read = true WHERE user_id = $1 AND read = false`,
      [userId],
    );
    return rowCount ?? 0;
  }
}
