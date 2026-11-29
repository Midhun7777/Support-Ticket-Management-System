# Deployment

The app is **deploy-ready**: a Node 22 backend (Express + TypeScript), PostgreSQL,
and a React/Vite SPA, all containerized. Only a few environment variables are
required. No build-time secrets are needed; nothing secret is committed.

> **Assignment note:** a *live* link can't be produced from this environment
> because it requires a cloud account + API token. Everything below is the exact
> one-command path to create it. Pick one provider.

---

## Required environment (production)

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | `postgresql://user:pass@host:5432/db`. Managed Postgres recommended. |
| `JWT_SECRET` | yes | Strong random, **≥16 chars** in production. `openssl rand -hex 32`. |
| `NODE_ENV` | set | `production` (enforces strong `JWT_SECRET`, hides stack traces). |
| `PORT` | optional | Default `4000`. |
| `CORS_ORIGIN` | yes (frontend split) | Comma-separated allowed origins, e.g. `https://your-frontend.com`. `*` disables. |
| `APP_URL` | optional | Public base URL. |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | optional | Seed admin (idempotent). **Change password after first login.** |

Migrations + seed run automatically on start (`node dist/db/migrate.js &&
node dist/db/seed.js`); both are idempotent.

Frontend build-time: `VITE_API_URL` — base for API calls. Default `/api`
(same-origin via proxy). For a separately hosted backend set
`VITE_API_URL=https://your-backend.com/api` **and** add your frontend origin to
backend `CORS_ORIGIN`.

---

## Option A — Local / any VM with Docker (simplest)

```bash
JWT_SECRET=$(openssl rand -hex 32) docker compose up --build -d
# frontend http://localhost:8080   backend http://localhost:4000
```

`docker-compose.yml` starts PostgreSQL 16 + backend + frontend (nginx proxies
`/api` → backend). Persistent volume `pgdata`.

## Option B — Render (one click)

1. Push this repo to GitHub (already done).
2. Render dashboard → **New → Blueprint** → pick this repo → apply
   [`render.yaml`](../render.yaml).
   Or click **Deploy to Render** on the project README.
3. In the dashboard set the `sync: false` vars listed in `render.yaml`
   (`CORS_ORIGIN`, `SEED_ADMIN_PASSWORD`, `VITE_API_URL`), then **Redeploy**.
4. `JWT_SECRET` is auto-generated. DB is a managed PostgreSQL.

One-click URL template:

```
https://render.com/deploy?repo=https://github.com/Midhun7777/Support-Ticket-Management-System
```

## Option C — Any container platform (Fly.io / Railway / ECS / K8s / VPS)

```bash
npm ci && npm run build            # backend -> dist/
cd frontend && npm ci && npm run build   # frontend -> frontend/dist/

# Backend container:
docker build -t support-ticket-api .
docker run -p 4000:4000 \
  -e NODE_ENV=production \
  -e DATABASE_URL=postgresql://... \
  -e JWT_SECRET=... \
  -e CORS_ORIGIN=https://your-frontend.com \
  support-ticket-api

# Frontend container (nginx; proxies /api -> service named `backend`):
docker build -t support-ticket-web ./frontend
# or serve frontend/dist as a static SPA with VITE_API_URL set at build time.
```

`Procfile` is provided for non-Docker hosts: `web: node dist/db/migrate.js &&
node dist/db/seed.js && node dist/server.js`. On those platforms, frontend is
best served as static files (VITE_API_URL + CORS).

## After deploying

- `GET /api/health` → `{ success: true, data: { status: "ok" } }`.
- Log in as the seeded admin, **change the password**.
- Point `CORS_ORIGIN` at the real frontend origin; set `VITE_API_URL` for a
  separately hosted frontend.
- Record the **live URL** in `README.md` → *Submission Checklist → Live
  deployment link*.
