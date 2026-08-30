# Quickstart: Recurring Settings UX, Editing & Transfers

Validate [spec.md](./spec.md) after implementation on branch `016-recurring-settings-improvements`.

## Prerequisites

- Node.js 26+, pnpm, Docker Postgres
- `.env` with `DATABASE_URL`, auth vars, `SCHEDULER_SECRET` (for generation checks)
- Migrations applied (includes `RecurringDefinitionKind` + `transferToAccountId`)

```bash
export PATH="$HOME/.local/node/bin:$PATH"
docker compose up -d --wait
pnpm db:deploy
```

## 1. Unit — layout structure (SC-004)

```bash
pnpm test:unit tests/unit/recurring-settings-layout.test.ts
```

**Expected**: list row markup uses grid with dedicated actions column; no inline form marker in settings component export.

## 2. Integration — edit + description (US1, US2)

```bash
pnpm test:integration tests/integration/recurring-settings.test.ts
```

**Covers**:
- POST create + patch updates list within one save (SC-001)
- Patch updates list; past occurrence tx unchanged (SC-002)
- Patched `amountMinor` exact match after decimal entry (CR-003)
- Description saved, listed (truncated), copied to generated tx
- Household owner reassignment on edit
- Patch with changed `householdId` rejected
- Patch with archived account/category rejected with clear error
- Unauthorized edit/pause/delete denied with no mutation (SC-006, FR-013)

## 3. Integration — recurring transfers (US4)

Same file or extended scheduler suite:

```bash
pnpm test:integration tests/integration/recurring-settings.test.ts
pnpm test:integration tests/integration/recurring-scheduler.test.ts
```

**Expected**:
- Create transfer rule → `runAllDueRecurring` creates one transfer tx
- Balances: from −amount, to +amount; total unchanged (CR-001, CR-002)
- Cashflow/Sankey excludes transfer as income/expense (US4 scenario 3)
- Patch transfer amount/accounts → only future occurrence uses new values (T035)
- Paused or deleted transfer def → generation skipped (FR-012)
- Create with another user's account → forbidden (SR-002)
- Archived from or to account → `generationWarning`, no tx

## 4. Manual UI — modal add/edit

1. Open **Settings → Recurring**.
2. Confirm **no form below the list**; **Add rule** opens modal.
3. Add expense with description → appears as secondary muted line in list.
4. Click **Edit** → modal pre-filled; kind/household read-only on existing household rule.
5. Change amount → save → list updates.
6. Add **Transfer** kind → from/to accounts, no category/household.
7. Confirm help text mentions scheduled background generation (not dashboard).

## 5. Manual UI — desktop alignment

At ≥1280px width with 5+ rules (mix long titles + one warning):

**Expected**: Edit / Pause / Delete align vertically on every row.

## 6. Generation smoke

```bash
export SCHEDULER_SECRET=dev-only-change-me
pnpm recurring:run
```

After creating a due transfer rule:

**Expected**: JSON `createdCount ≥ 1`; DB shows transfer transaction with both account legs.

## 7. Contract smoke

```bash
pnpm test:contract
```

**Expected**: OpenAPI documents `transfer` kind and nullable `categoryId` / `transferToAccountId` after delta merged into 002 contract.

## 8. Manual UI — SC-003 usability walkthrough

Timed moderated walkthrough on desktop (≥1280px). **Pass**: complete within **2 minutes**.

1. Open **Settings → Recurring** → **Add rule**.
2. Create an expense with title, amount, account, category, optional description → save.
3. Click **Edit** on the new rule → change amount and description → save.
4. Confirm list shows updated values and truncated description line.

**Expected**: steps 1–4 complete in under 2 minutes without confusion or dead ends (SC-003).

## Regression

```bash
pnpm test:integration tests/integration/household-proxy-recurring.test.ts
pnpm test:integration tests/integration/recurring-scheduler.test.ts
```

**Expected**: existing income/expense generation and proxy attribution still pass.
