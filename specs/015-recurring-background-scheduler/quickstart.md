# Quickstart: Recurring Background Scheduler

Validate [spec.md](./spec.md) FR-001–FR-011 and SC-001–SC-007 after implementation.

## Prerequisites

- Node.js 26+, pnpm, Docker Postgres (see repo [README](../../README.md))
- `.env` with `DATABASE_URL`, auth vars, and **`SCHEDULER_SECRET`** (any long random string for local dev)
- Feature branch `015-recurring-background-scheduler` with migrations applied

## 1. Unit tests — schedule helpers (unchanged)

```bash
pnpm test:unit tests/unit/recurring-schedule.test.ts
```

**Expected**: all pass (FR-025/FR-026 date logic).

## 2. Integration — global generation without login

```bash
pnpm test:integration tests/integration/recurring-scheduler.test.ts
```

**Covers** (to be implemented):
- `runAllDueRecurring()` creates due txs for two users in one call (SC-001); cross-user list isolation (SR-003)
- Second call returns `createdCount: 0` (SC-002); parallel internal route invokes still one occurrence (T034)
- FR-025 activate-skip and SC-003 multi-month catch-up within lookback (T008)
- FR-010 settlement stale after household generation (T032); CR-002 balance FR-021 (T033)
- FR-009 proxy attribution via migrated household-proxy test (T010)
- Archived account sets `generationWarning`; un-archive + rerun clears it (SC-007, FR-011)
- Lookback limited to current + previous month; third month back not backfilled (FR-006)
- Dashboard/settings loaders do not create occurrences (T022, T035)

## 3. Local manual scheduler run

With dev server running (`pnpm dev`):

```bash
export SCHEDULER_SECRET=dev-only-change-me   # must match .env
pnpm recurring:run
```

Equivalent `curl`:

```bash
export SCHEDULER_SECRET=dev-only-change-me   # must match .env
curl -sS -X POST http://localhost:3000/api/internal/recurring/run-all \
  -H "Authorization: Bearer $SCHEDULER_SECRET" | jq
```

**Expected**: `{ "createdCount": N, "skippedCount": M, "warningCount": W }` with HTTP 200.

**Negative**: same request without header → **401**.

## 4. Dashboard does not generate (FR-007)

1. Create active recurring definition due today; ensure no occurrence row exists.
2. Open personal dashboard in browser (do **not** call internal route).
3. Confirm no new transaction for that month.
4. Run step 3 `curl` internal route.
5. Refresh dashboard — transaction appears.

## 5. User run-due removed (FR-008)

```bash
# As authenticated user session — MUST NOT exist or MUST return 404/403
curl -sS -o /dev/null -w "%{http_code}" -X POST http://localhost:3000/api/v1/recurring/run-due \
  -H "Cookie: ..." 
```

**Expected**: **404** (route removed) or **403** if temporarily gated.

## 6. Recurring settings warning UI (FR-011)

1. Create recurring expense on an account; archive that account.
2. Run internal scheduler route.
3. Open **Settings → Recurring** — definition shows warning text from `generationWarning`.
4. Un-archive account (or change account on definition); run scheduler again after occurrence is due.
5. Warning cleared after successful generation.

## 7. Helm — CronJob rendered

```bash
helm template tracker charts/tracker \
  --set recurringScheduler.enabled=true \
  --set recurringScheduler.secret.create=true \
  --set recurringScheduler.secret.value=test-secret \
  | grep -A2 "kind: CronJob"
```

**Expected**: `CronJob` named like `<release>-recurring-scheduler` with schedule `0 5 * * *`.

```bash
pnpm test:chart
```

**Expected**: chart tests include scheduler enabled/disabled and secret validation cases.

## 8. Contract smoke

```bash
pnpm test:contract
pnpm test:unit tests/unit/scheduler-auth-layout.test.ts
```

**Expected**: OpenAPI smoke no longer lists `/recurring/run-due`; internal route excluded from public openapi.yaml; no client-exposed scheduler secret (SR-002).

## Kubernetes smoke (optional)

After `helm upgrade --install` with `recurringScheduler.enabled=true`:

```bash
kubectl create job --from=cronjob/<release>-recurring-scheduler manual-run-1
kubectl logs job/manual-run-1
```

**Expected**: log shows JSON result with HTTP 200; due recurring transactions appear in DB.
