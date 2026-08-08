# Quickstart Validation: Expense & Income Tracker

Validate the feature end-to-end against [spec.md](./spec.md), [data-model.md](./data-model.md), and [contracts/openapi.yaml](./contracts/openapi.yaml).

## Prerequisites

- Node.js 22+
- pnpm
- Docker (PostgreSQL; optional OIDC test IdP)
- OIDC client credentials for a test provider (or compose IdP)

## Setup

```bash
# from repo root (after implementation scaffolding exists)
docker compose up -d
cp .env.example .env   # set OIDC issuer, client id/secret, DATABASE_URL, AUTH_SECRET
pnpm install
pnpm prisma migrate deploy
pnpm dev
```

Open the app URL from the dev script output. Sign-in must offer **OIDC only**.

## Validation scenarios

### 1. Auth gate

1. Open the app signed out → prompted for OIDC; no expense data visible.
2. Complete OIDC login → land on **dashboard** for the current month.
3. Sign out from profile menu → protected data inaccessible.

### 2. Personal setup + Add Transaction

1. Set personal currency (before any txs).
2. Create one account and income/expense categories.
3. From dashboard (and again from another screen), open **Add Transaction**.
4. Save an income and an expense with exact known minor amounts.
5. `GET /api/v1/dashboard/cashflow?yearMonth=YYYY-MM` (UTC month) →
   `leftoverMinor = incomeTotalMinor - expenseTotalMinor` exactly.
6. Attempt currency change after first tx → **409 / blocked**.
7. Edit and delete a personal transaction via UI → list updates; PATCH/DELETE succeed for owner only.

### 3. Sankey overview

1. With fixture data, confirm UI Sankey left/middle/right matches cashflow DTO.
2. Switch month with different fixtures → totals update; empty month shows zero empty state.

### 4. Household invite + historized split

1. User A creates household in A’s currency.
2. A invites B by email (B must already exist via OIDC).
3. Before accept: B not in active split.
4. B accepts with shares summing to 10000 bps.
5. Change default split → history lists prior version; older txs keep prior effective ratio.

### 5. Household transaction + settlement

1. A pays a household expense; optional override on a second expense.
2. Ensure each member has a default or at least one active account; settle month → pairwise transfers posted to those accounts.
3. Sum of nets / transfers is zero; amounts match hand calculation per [research.md](./research.md) §10.
4. Edit a household tx in that month → settlement **stale**.
5. Re-settle → prior settlement txs voided/replaced; new pairwise entries match recalc.
6. Attempt leave with unsettled/stale month involving the member → **blocked**.
7. Remove a member’s only account and attempt settle → fails with clear error; no partial settlement rows.

### 6. Security checks

1. User A cannot `GET/PATCH/DELETE` B’s personal transactions (404/403).
2. Non-member cannot read household settlements; former member loses household access but keeps personal ledger rows.
3. No tokens/secrets in error payloads or URLs.
4. Script payload in transaction title is rejected or safely rendered (no script execution).

## Automated commands (once wired)

```bash
pnpm test:unit          # exact split/settlement cases
pnpm test:integration   # authz + DB transactions
pnpm test:contract      # responses vs openapi.yaml
pnpm test:e2e           # Playwright smoke
```

## Expected outcomes

- All constitution money/authz checks green with **exact** integer assertions.
- Manual scenarios above pass without currency conversion or float formatting hacks.
- OpenAPI paths used by the UI match `contracts/openapi.yaml`.
