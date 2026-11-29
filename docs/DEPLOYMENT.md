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

## Option D — Vercel Services (one project, multiple services)

Repo config is provided in root `vercel.json`. Vercel Services mode defines two
services in one Vercel project on one domain:

- `app`: Node/Express backend, root `.`, framework `express`, builds `npm run build`, entrypoint `dist/server.js`.
- `frontend`: React/Vite SPA, root `frontend`, framework `vite`, builds `npm run build`, output `dist`.

Public routing, most-specific first:

1. `/api/(.*)` → `app`
2. `/api` → `app`
3. `/(.*)` → `frontend`

`app` is also public on `/api`. `frontend` is public on `/`. Internal service
traffic uses a caller-declared binding on `frontend`:

```json
{ "type": "service", "service": "app", "format": "url", "env": "APP_SERVICE_URL" }
```

Vercel injects `APP_SERVICE_URL`; do not set it yourself. The frontend keeps
using same-origin `/api` in production; `frontend/vite.config.js` reads
`APP_SERVICE_URL` (or `APP_URL`/`API_URL`) for local/dev proxying. Bindings
resolve at runtime in functions, not during builds or middleware. If `app`
should stay internal only, remove the `/api` rewrite and expose the frontend's
server-side proxy instead; the current `frontend` Vite service is static.

Still required: `DATABASE_URL`, `JWT_SECRET` (strong, ≥16 chars), `NODE_ENV=production`,
and `CORS_ORIGIN=https://<your-vercel-app>.vercel.app`. Same-origin `/api`
usually needs no `VITE_API_URL`. Only set `VITE_API_URL` if calling a separate
external API; it is inlined by Vite at build time. Local `npm run dev` still
uses `localhost:5173` + `localhost:4000`; `vercel dev` runs all services and
injects bindings. Use `vercel dev` (or `npx vercel@latest dev`) to test.

## Option E — Netlify (static frontend SPA)

Netlify here deploys **only the frontend**; host the API separately. Repo
config is provided in root `netlify.toml`.

Dashboard settings (the `netlify.toml` overrides most):

| Setting | Value |
|---|---|
| Base directory | `frontend` (or leave repo root; `netlify.toml` sets `base = "frontend"`) |
| Build command | `npm ci && npm run build` |
| Publish directory | `dist` (relative to base; i.e. `frontend/dist` from repo root) |
| Node version | `22` |

SPA redirect (already in `netlify.toml`): `/* -> /index.html` `200`. Build-time
env: `VITE_API_URL=https://<your-backend>/api`; backend
`CORS_ORIGIN=https://<your-site>.netlify.app`. The Netlify **dashboard** URL is
separate from the deployed site; if `app.netlify.com/...` shows "not found",
ensure the project exists in your Netlify account and use **Projects → your
site → Deploys → Trigger deploy** (or **Add new project → Import from Git**).
A deployed-site 404 means publish directory / SPA redirect is wrong, not the
dashboard route.

## After deploying

- `GET /api/health` → `{ success: true, data: { status: "ok" } }`.
- Log in as the seeded admin, **change the password**.
- Point `CORS_ORIGIN` at the real frontend origin; set `VITE_API_URL` for a
  separately hosted frontend.
- Record the **live URL** in `README.md` → *Submission Checklist → Live
  deployment link*.
