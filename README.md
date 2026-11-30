# Support Ticket Management System

[![CI](https://github.com/Midhun7777/Support-Ticket-Management-System/actions/workflows/ci.yml/badge.svg)](https://github.com/Midhun7777/Support-Ticket-Management-System/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

A **Mini Helpdesk**: users register, raise support tickets, track status, and
comment; administrators manage and resolve every ticket. Built as a clean,
well-tested **Node.js + Express + TypeScript** backend with **PostgreSQL**, an
**event-driven workflow**, **JWT auth + role-based authorization**, and a
**React** frontend.

> Assignment: *Full Stack Developer – Technical Assignment — "Support Ticket
> Management System"*.

---

### 🌐 Live Deployment & Demo

* **Live Web Application (Frontend):** [https://support-ticket-web-53kj.onrender.com/](https://support-ticket-web-53kj.onrender.com/)
* **Live REST API (Backend):** [https://support-ticket-api-vzke.onrender.com](https://support-ticket-api-vzke.onrender.com)
* **API Health Endpoint:** [https://support-ticket-api-vzke.onrender.com/api/health](https://support-ticket-api-vzke.onrender.com/api/health)
* **📖 Full How-To-Use Guide:** See [`docs/USER_GUIDE.md`](./docs/USER_GUIDE.md)

**Pre-seeded Admin Account:**
* **Email:** `admin@example.com`
* **Password:** `Admin@12345`

*(You can also click "Sign up" on the web app to create and test a regular User account).*

---

## Table of Contents
- [User & Evaluator Guide](#user--evaluator-guide)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [API Documentation](#api-documentation)
- [Event-Driven Workflow](#event-driven-workflow)
- [Database Design](#database-design)
- [Authentication & Authorization](#authentication--authorization)
- [Testing](#testing)
- [Docker](#docker)
- [Deployment](#deployment)
- [Submission Checklist](#submission-checklist)

---

## User & Evaluator Guide

For a step-by-step interactive manual covering user workflows, admin dashboards, filtering, comments, notifications, and API testing, please refer to:
👉 **[`docs/USER_GUIDE.md`](./docs/USER_GUIDE.md)**

---

## Features

**User Authentication**
- Register / login; **JWT** access tokens; **bcrypt** password hashing.
- Two roles: `user` and `admin`; role-based access control on every route.
- Password policy (min 8, uppercase + lowercase + number); email normalisation;
  no password hashes in responses; no user-enumeration on login.

**Ticket Management (users)**
- Create tickets (title, description, category, priority, status).
- View own submitted tickets.
- Edit own ticket content (while not resolved/closed).
- Delete own ticket (while not resolved/closed).
- Track status; add comments.
- Categories: `general, billing, technical, account, feature_request, other`.
- Priority: `low, medium, high, urgent`. Status: `open, in_progress, resolved, closed`.

**Admin Management**
- View **all** tickets (any owner).
- Filter by **status** and **priority** (and category / owner / assignee).
- Update **status** and **priority**; assign tickets; manage any user's tickets.
- View ticket detail + associated comments.
- `resolvedAt` set on resolve; cleared on reopen.

**Comments**
- Users comment on own tickets; admins respond to any ticket.
- Comments linked to ticket + user; store author role.

**Event-Driven Workflow** (Section 4)
- Events: `TicketCreated`, `TicketUpdated`, `StatusChanged`, `CommentAdded`, `TicketResolved`.
- Async `EventBus`; actions: **append to activity log** + **generate notifications**.
- Listener failures are isolated; events never break the request.

**Bonus**
- Search + **pagination** + **sorting** + filtering.
- **Dashboard stats** (`/api/admin/stats`).
- **Activity log** (`/api/admin/activity`).
- **Notifications** (in-app, mark-read, unread count).
- **Automated tests** (Vitest + Supertest + pg-mem).
- **React frontend**.
- **Docker** + **docker-compose**.
- **OpenAPI** docs + DB design docs.

---

## Tech Stack

| Layer | Choice |
|---|---|
| Backend | **Node.js 22**, **Express 4**, **TypeScript** |
| Database | **PostgreSQL 16**, `pg` (node-postgres), SQL migrations |
| Auth | **JWT** (`jsonwebtoken`), **bcrypt** (`bcryptjs`) |
| Validation | **zod** |
| Security | `helmet`, `cors`, `express-rate-limit`, parameterized queries |
| Events | custom async `EventBus` |
| Testing | **Vitest**, **Supertest**, **pg-mem** (in-memory Postgres) |
| Frontend | **React 18** + **Vite** |
| Container | **Docker**, **docker-compose** |

---

## Architecture

Clean separation of responsibilities, dependency-injected, testable:

```
HTTP (Express routes + middleware)
        │   validation (zod) · auth (JWT) · role guards · rate limit
        ▼
Services            (business logic + authorization; AuthService, TicketService,
                     CommentService, NotificationService, ActivityService)
        │   emits domain events
        ▼
EventBus            (async; activity-log + notification listeners)
        ▼
Repository          (PostgresRepository : Repository interface)
        ▼
PostgreSQL
```

- **Routes** are thin; **services** own logic; **repositories** own SQL.
- **AppError** + centralized **error handler** → consistent JSON error shape.
- **`createApp(repo)`** factory injects the repository → trivial to test.
- **`Repository`** interface decouples services from the database.

### Response shape
Success: `{ "success": true, "data": ..., "pagination"?: ... }`
Error:   `{ "success": false, "error": { "code", "message", "details"? } }`

---

## Project Structure

```
src/
  server.ts                 # entrypoint + graceful shutdown
  app.ts                    # Express factory: security, CORS, routes, error handler
  config/env.ts             # typed env config (fail-fast on missing JWT secret)
  auth/                     # jwt, password, requireAuth/requireRole middleware
  errors/AppError.ts        # typed HTTP errors
  middleware/               # errorHandler, notFound
  validation/               # zod schemas + validate() middleware
  repositories/             # Repository interface + PostgresRepository
  services/                 # Auth/Ticket/Comment/Notification/Activity services
  events/                   # EventBus, event types, listeners (activity+notifications)
  routes/                   # auth, tickets, admin, notifications, health
  db/                       # pool, migrate, seed, Db interface
  utils/                    # asyncHandler, id, pagination
migrations/001_init.sql     # PostgreSQL schema
docs/                       # OpenAPI spec + database design
tests/                      # Vitest integration + unit tests (pg-mem)
frontend/                   # React + Vite SPA
Dockerfile  docker-compose.yml
```

---

## Getting Started

### Prerequisites
- Node.js **18+** (tested on 22)
- PostgreSQL **14+** (or use Docker)

### Backend
```bash
# 1. install
npm install

# 2. configure
cp .env.example .env        # edit DATABASE_URL, JWT_SECRET

# 3. create the database (example with createdb)
createdb support_tickets

# 4. apply migrations + seed an admin
npm run migrate
npm run seed                # admin@example.com / Admin@12345 (change after first login!)

# 5. run
npm run dev                 # http://localhost:4000
```

### Frontend
```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173 (proxies /api -> :4000)
```

### Build
```bash
npm run build               # backend -> dist/
cd frontend && npm run build # frontend -> frontend/dist/
```

---

## Environment Variables

See [`.env.example`](./.env.example). Key ones:

| var | default | notes |
|---|---|---|
| `NODE_ENV` | `development` | `production` enforces strong `JWT_SECRET` |
| `PORT` | `4000` | |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/support_tickets` | or `PG*` vars |
| `JWT_SECRET` | dev fallback | **required, ≥16 chars in production** |
| `JWT_EXPIRES_IN` | `1d` | jsonwebtoken `expiresIn` |
| `BCRYPT_SALT_ROUNDS` | `10` | |
| `CORS_ORIGIN` | `http://localhost:5173` | comma-separated or `*` |
| `SEED_ADMIN_*` | see `.env.example` | used by `npm run seed` |

---

## API Documentation

Full **OpenAPI 3.0** spec: [`docs/openapi.yaml`](./docs/openapi.yaml).
(Load in Swagger Editor / Postman.) Base URL `http://localhost:4000`.
**Postman collection:** [`docs/postman_collection.json`](./docs/postman_collection.json)
(set `baseUrl`; Login/Register auto-store `token`).
All `/api/tickets`, `/api/admin`, `/api/notifications` require
`Authorization: Bearer <JWT>`; `/api/admin/*` requires `role=admin`.

### Quick reference

**Auth**
```
POST /api/auth/register   { name, email, password }            -> 201 { user, token }
POST /api/auth/login      { email, password }                  -> 200 { user, token }
GET  /api/auth/me                                              -> 200 user
```

**Tickets (user)**
```
POST   /api/tickets                 { title, description, category?, priority? } -> 201
GET    /api/tickets                 ?status&priority&category&search|q&page&limit&sortBy&sortOrder
GET    /api/tickets/:id
PATCH  /api/tickets/:id             { title?, description?, category?, priority? }   (own)
PUT    /api/tickets/:id             (alias)
DELETE /api/tickets/:id                                                             (own)
POST   /api/tickets/:id/comments    { body }                                        -> 201
GET    /api/tickets/:id/comments
```

**Admin**
```
GET    /api/admin/tickets           ?status&priority&category&search&page&limit&sortBy&sortOrder
PATCH  /api/admin/tickets/:id       { status?, priority?, assignedTo? }
PUT    /api/admin/tickets/:id       (alias)
GET    /api/admin/stats
GET    /api/admin/activity          ?eventType&ticketId&actorId&page&limit
```

**Notifications**
```
GET    /api/notifications           ?unreadOnly&page&limit
GET    /api/notifications/unread-count
PATCH  /api/notifications/:id/read
POST   /api/notifications/read-all
```

**System**
```
GET    /api/health
GET    /                             (API info)
```

### Example
```bash
TOKEN=$(curl -s -X POST localhost:4000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"Admin@12345"}' | jq -r .data.token)

curl localhost:4000/api/admin/stats -H "Authorization: Bearer $TOKEN"
```

---

## Event-Driven Workflow

`EventBus` (`src/events/EventBus.ts`) supports `on`, `onAny`, `emit` (awaited,
failure-isolated). `registerEventListeners` (`src/events/registerListeners.ts`)
attaches two actions to **every** event:

1. **Activity log** — inserts an immutable `activity_logs` row.
2. **Notifications** — creates in-app notifications for relevant users
   (admins on new tickets; owner on update/status/resolve/comment; never self).

| Event | Emitted when |
|---|---|
| `TicketCreated` | a ticket is created |
| `TicketUpdated` | ticket content/priority/assignment changes |
| `StatusChanged` | admin changes status |
| `TicketResolved` | status becomes `resolved` (in addition to `StatusChanged`) |
| `CommentAdded` | a user/admin adds a comment |

---

## Database Design

PostgreSQL; full details in [`docs/database.md`](./docs/database.md).

Tables: `users`, `tickets`, `comments`, `activity_logs`, `notifications`,
`schema_migrations`. UUID v4 text PKs; `TIMESTAMPTZ`; FKs with `CASCADE`/
`SET NULL`; `CHECK` constraints on `role`/`status`/`priority`; indexes on hot
columns; parameterized queries; `ILIKE` search; semantic sort ranks. Migrations
via `npm run migrate`; admin seed via `npm run seed`.

---

## Authentication & Authorization

- `POST /api/auth/register` → always `role=user` (admins seeded separately; no
  self-promotion). `POST /api/auth/login` → JWT.
- JWT claims `{ sub, email, role }`, HMAC-signed with `JWT_SECRET`, `expiresIn`.
- `requireAuth` (Bearer token) + `requireRole`/`requireAdmin`.
- **Object-level authorization**: users can only view/edit/delete/comment on
  **own** tickets; admins can manage **any** ticket. Enforced in services.
- **Owner edit/delete** blocked once ticket `resolved`/`closed`.
- **Status changes** restricted to admins.
- Input validation (zod), safe SQL, no secret leakage, security headers, rate
  limiting, CORS allowlist, graceful error handling (no stack traces in prod).

---

## Testing

```bash
npm test            # vitest run
npm run test:watch
npm run test:coverage
```
- **Integration** tests spin up an isolated **in-memory PostgreSQL (pg-mem)**,
  apply the real migration, and exercise the full HTTP stack via Supertest.
- **Unit** tests for `EventBus`, validation, auth.
- 50+ tests covering auth, tickets, comments, admin, events, notifications,
  access control, validation, pagination/filtering.

---

## Docker

```bash
JWT_SECRET=$(openssl rand -hex 32) docker compose up --build
```
- `db` PostgreSQL + persistent volume; `backend` :4000 (runs migrate + seed);
  `frontend` :8080 (nginx SPA + `/api` proxy).
- Backend image: `Dockerfile`. Frontend image: `frontend/Dockerfile`.
- Change the seeded admin password after first login; set a real `JWT_SECRET`.

---

## Deployment

Deploy-ready: Docker, managed PostgreSQL, one required secret (`JWT_SECRET`).
See [`docs/DEPLOYMENT.md`](./docs/DEPLOYMENT.md) for full steps.

**Simplest (local / VM):**
```bash
JWT_SECRET=$(openssl rand -hex 32) docker compose up --build -d
```

**One-click cloud:** a Render Blueprint is included ([`render.yaml`](./render.yaml)):
```text
https://render.com/deploy?repo=https://github.com/Midhun7777/Support-Ticket-Management-System
```
Set `CORS_ORIGIN`, `SEED_ADMIN_PASSWORD`, `VITE_API_URL`; redeploy. `Procfile`
for non-Docker hosts. **CI** runs tests + builds + prod audit on every push
(`.github/workflows/ci.yml`).

---

## Submission Checklist

- [x] Complete source (backend + frontend).
- [x] README: project, setup, tech, implementation decisions.
- [x] API documentation: `docs/openapi.yaml` + `docs/postman_collection.json`.
- [x] Database design: `docs/database.md` + `migrations/001_init.sql`.
- [x] Event handling & action management.
- [x] Automated tests (83) + CI workflow.
- [x] Docker support + `.dockerignore`.
- [x] **GitHub repository**: pushed to
      [`Midhun7777/Support-Ticket-Management-System`](https://github.com/Midhun7777/Support-Ticket-Management-System).
- [x] **Deploy-ready**: `docs/DEPLOYMENT.md`, `render.yaml`, `Procfile`,
      `docker-compose.yml`; migrations + seed run on start.
- [x] **Live deployment link**:
      - **Web App (Frontend)**: [https://support-ticket-web-53kj.onrender.com/](https://support-ticket-web-53kj.onrender.com/)
      - **API Backend**: [https://support-ticket-api-vzke.onrender.com](https://support-ticket-api-vzke.onrender.com)
      - **API Health**: [https://support-ticket-api-vzke.onrender.com/api/health](https://support-ticket-api-vzke.onrender.com/api/health)
- [x] **Comprehensive How-To-Use Guide**: [`docs/USER_GUIDE.md`](./docs/USER_GUIDE.md)

---

## Notes
- **Security:** no secrets committed; `.env` git-ignored; `npm audit
  --omit=dev` clean; security headers + rate limiting + validation; JWT secret
  enforced in production.
- Keep `JWT_SECRET` secret; change seeded admin password.
- MIT licensed (`LICENSE`).
