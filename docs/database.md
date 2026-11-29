# Database Design

The system uses **PostgreSQL** (v14+). The schema is applied by `npm run migrate`
(forward-only SQL migrations in [`migrations/`](../migrations)), which is safe to
run repeatedly.

## Entity-Relationship Overview

```
users 1───< tickets            (tickets.created_by  -> users.id)
users 1───< tickets            (tickets.assigned_to -> users.id, nullable)
tickets 1───< comments         (comments.ticket_id  -> tickets.id)
users 1───< comments           (comments.author_id  -> users.id)
tickets 1───< activity_logs    (activity_logs.ticket_id -> tickets.id, nullable)
users 1───< activity_logs      (activity_logs.actor_id  -> users.id, nullable)
users 1───< notifications      (notifications.user_id  -> users.id)
tickets 1───< notifications    (notifications.ticket_id -> tickets.id, nullable)
```

Foreign keys use `ON DELETE CASCADE` for owned children (comments, notifications)
and `ON DELETE SET NULL` for soft references (assigned_to, activity/notification
ticket links). Deleting a user removes their tickets/comments; deleting a ticket
removes its comments/notifications and clears activity references.

## Tables

### `users`
| column | type | notes |
|---|---|---|
| `id` | `TEXT PK` | app-generated UUID v4 |
| `name` | `TEXT NOT NULL` | display name |
| `email` | `TEXT NOT NULL UNIQUE` | stored lowercased |
| `password_hash` | `TEXT NOT NULL` | bcrypt; never returned by the API |
| `role` | `TEXT NOT NULL DEFAULT 'user'` | `CHECK (role IN ('user','admin'))` |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | default `now()` |

### `tickets`
| column | type | notes |
|---|---|---|
| `id` | `TEXT PK` | UUID v4 |
| `title` | `TEXT NOT NULL` | 3–200 chars (app-validated) |
| `description` | `TEXT NOT NULL` | |
| `category` | `TEXT NOT NULL DEFAULT 'general'` | closed set, app-validated |
| `priority` | `TEXT NOT NULL DEFAULT 'medium'` | `CHECK IN (low,medium,high,urgent)` |
| `status` | `TEXT NOT NULL DEFAULT 'open'` | `CHECK IN (open,in_progress,resolved,closed)` |
| `created_by` | `TEXT NOT NULL FK -> users.id` | `ON DELETE CASCADE` |
| `assigned_to` | `TEXT NULL FK -> users.id` | `ON DELETE SET NULL` |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `updated_at` bumped on every update |
| `resolved_at` | `TIMESTAMPTZ NULL` | set when status -> `resolved`, cleared on reopen |

Indexes: `created_by`, `assigned_to`, `status`, `priority`, `category`,
`created_at DESC`.

### `comments`
| column | type | notes |
|---|---|---|
| `id` | `TEXT PK` | UUID v4 |
| `ticket_id` | `TEXT NOT NULL FK -> tickets.id` | `ON DELETE CASCADE` |
| `author_id` | `TEXT NOT NULL FK -> users.id` | `ON DELETE CASCADE` |
| `author_role` | `TEXT NOT NULL` | `CHECK IN (user,admin)` snapshot |
| `body` | `TEXT NOT NULL` | 1–2000 chars |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | |

Indexes: `ticket_id`, `author_id`, `created_at DESC`.

### `activity_logs` (event log)
Immutable audit trail produced by the event-driven workflow.
| column | type | notes |
|---|---|---|
| `id` | `TEXT PK` | UUID v4 |
| `event_type` | `TEXT NOT NULL` | `TicketCreated`, `TicketUpdated`, `StatusChanged`, `CommentAdded`, `TicketResolved` |
| `ticket_id` | `TEXT NULL FK` | `ON DELETE SET NULL` |
| `actor_id` | `TEXT NULL FK -> users.id` | `ON DELETE SET NULL` |
| `actor_role` | `TEXT NULL` | snapshot |
| `summary` | `TEXT NOT NULL` | human-readable |
| `metadata` | `TEXT NOT NULL DEFAULT '{}'` | JSON string of event payload |
| `created_at` | `TIMESTAMPTZ` | |

### `notifications`
| column | type | notes |
|---|---|---|
| `id` | `TEXT PK` | UUID v4 |
| `user_id` | `TEXT NOT NULL FK -> users.id` | `ON DELETE CASCADE` |
| `type` | `TEXT NOT NULL` | `ticket_created`, `ticket_updated`, `status_changed`, `comment_added`, `ticket_resolved` |
| `title` / `body` | `TEXT NOT NULL` | |
| `ticket_id` | `TEXT NULL FK -> tickets.id` | `ON DELETE CASCADE` |
| `read` | `BOOLEAN NOT NULL DEFAULT false` | |
| `created_at` | `TIMESTAMPTZ` | |

### `schema_migrations`
Tracks applied migration filenames.

## Conventions
- **Primary keys**: application-generated UUID v4 stored as `TEXT` (portable,
  no DB extension, no sequence coupling).
- **Timestamps**: `TIMESTAMPTZ`, UTC, `now()` defaults.
- **Enums**: enforced both in app (zod) and DB (`CHECK`) for status/priority/role.
- **Search**: `ILIKE` on `title`/`description` with escaped wildcards.
- **Parameterized queries only** — no string interpolation into SQL.
- **Sorting**: whitelisted columns; `priority`/`status` ordered by semantic rank.

## Migrations
```
npm run migrate
```
Reads `migrations/*.sql` in order, applies unapplied files inside a transaction,
records them in `schema_migrations`. Seed an admin with `npm run seed`.
