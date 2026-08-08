# Tracker

OIDC-only web app for personal and household expense/income tracking with exact integer money math and Sankey cashflow.

## Prerequisites

- Node.js 22+
- pnpm
- Docker (PostgreSQL)

## Setup

```bash
export PATH="$HOME/.local/node/bin:$PATH"   # if needed
docker compose up -d
cp .env.example .env                       # set DATABASE_URL, AUTH_SECRET, AUTH_OIDC_*
pnpm install
pnpm prisma migrate deploy
pnpm dev
```

Postgres is mapped to host port **5433** by default (see `docker-compose.yml`).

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
