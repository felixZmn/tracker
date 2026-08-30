# Quickstart Validation: Dashboard, Household Overview & Recurring

Validate feature 002 against [spec.md](./spec.md), [data-model.md](./data-model.md), and [contracts/openapi.yaml](./contracts/openapi.yaml). Builds on a working 001 deployment.

## Prerequisites

- Node.js 22+, pnpm, Docker (Postgres), OIDC test credentials
- App from feature 001 runnable (`pnpm dev` after migrate)
- Optional SMTP env for real invite email (`SMTP_URL` or host/auth); otherwise console/`logged` delivery is acceptable in dev

## Setup

```bash
docker compose up -d
# ensure .env has DATABASE_URL, AUTH_*, OIDC_*, optional SMTP_*
pnpm install
pnpm db:migrate
pnpm dev
```

Sign in via OIDC only.

## Validation scenarios

### 1. Sankey layout + labels

1. Seed a UTC month with ≥2 income categories and ≥2 expense categories.
2. Open personal dashboard for that month.
3. Confirm left = incomes, middle = combined income cashflow, right = expense categories + leftover/shortfall.
4. Confirm no label clipping at the left or right chart edges, including long category names; empty month shows empty state (no broken diagram).

### 2. Household badge on personal history

1. Create one personal expense and one household-tagged expense.
2. On personal transaction list, only household (and settlement) rows show shared indicator.

### 3. Opening balance + live balances + transfers

1. Create account A with opening balance `10000` minor; account B with `0`.
2. `GET /api/v1/dashboard/balances` → A = 10000, B = 0, total = 10000.
3. Add income `2000` on A, expense `500` on A → A = 11500.
4. Transfer `3000` A→B → A = 8500, B = 3000, total unchanged at 11500.
5. Change dashboard month → balances unchanged.
6. Patch A opening to `5000` → A current becomes 3500 (recomputed).
7. Confirm Sankey/trends for the month **do not** include the transfer amount as income or expense.

### 4. Multi-month bars

1. Seed three UTC months with known income/expense totals.
2. `GET /api/v1/dashboard/trends?endMonth=YYYY-MM&months=6` → each month pair matches independent sums; missing side is `0`.
3. Open the personal (and household) dashboard: the bar chart has faint horizontal money guides with amount labels; there is no “full height” caption and no vertical lines between months (FR-027 / SC-011).

### 5. Household dashboard + who-owes-whom

1. As member, open household dashboard.
2. Charts use household-tagged activity only.
3. For current unsettled month with known splits, who-owes-whom matches hand calculation; nets sum to zero.
4. Status reflects live / active / stale appropriately.
5. Non-member `GET .../dashboard/*` → 403.

### 6. Invite any email + expiry

1. Invite a never-seen email → pending invite; email send attempted (`sent` or `logged` in dev).
2. Link contains opaque token; accept without OIDC cannot access household data.
3. After forcing `expiresAt` into the past, token accept → 410 / rejected.
4. Invite existing user email, accept before expiry with valid shares → membership works as before.

### 7. Recurring monthly

1. Create personal recurring expense, `dayOfMonth=31`, active.
2. `POST /api/internal/recurring/run-all` with bearer `SCHEDULER_SECRET` (see `specs/015-recurring-background-scheduler/quickstart.md`) → one tx for current month on last day if needed.
3. Run again → `createdCount` 0 (no duplicate).
4. Create recurring income; confirm kind posts as income.
5. Disable definition → no further months generated.
6. Household recurring expense (as member) tags household on generated tx.

## Automated checks

```bash
pnpm test:unit
pnpm test:integration
pnpm test:contract
pnpm test:e2e   # when smoke coverage exists for 002
```

Exact assertions required for balance formula, transfer net-zero, invite expiry, and recurring idempotency (constitution IV).
