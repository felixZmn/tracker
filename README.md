# Tracker

OIDC-only web app for personal and household expense/income tracking with exact integer money math and Sankey cashflow.

## Prerequisites

- Node.js 22+
- pnpm
- Docker (PostgreSQL)

## Local database (Docker)

Start Postgres for local development (port **5433** → container `5432`):

```bash
docker compose up -d
```

Useful variants:

```bash
docker compose up -d --wait   # wait until Postgres is healthy
docker compose ps             # status
docker compose logs -f postgres
docker compose down           # stop (keeps volume)
docker compose down -v        # stop and wipe data volume
```

Default connection (also in `.env.example`):

`postgresql://tracker:tracker@localhost:5433/tracker?schema=public`

## Setup

```bash
export PATH="$HOME/.local/node/bin:$PATH"   # if needed
docker compose up -d
cp .env.example .env                       # set DATABASE_URL, AUTH_SECRET, AUTH_OIDC_*
pnpm install
pnpm prisma migrate deploy
pnpm dev
```

## Scripts

| Command | Purpose |
|---------|---------|
| `pnpm dev` | Next.js dev server |
| `pnpm build` | Production build |
| `pnpm test:unit` | Domain unit tests |
| `pnpm test` | Unit + integration + contract (needs DB) |
| `pnpm test:e2e` | Playwright (set `E2E_OIDC_READY=1` for full OIDC) |

## Spec Kit

Feature artifacts live under `specs/001-expense-income-tracker/` (spec, plan, tasks, OpenAPI, quickstart).
