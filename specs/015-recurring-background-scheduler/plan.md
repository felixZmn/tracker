# Implementation Plan: Recurring Background Scheduler

**Branch**: `015-recurring-background-scheduler` | **Date**: 2026-08-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/015-recurring-background-scheduler/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Move recurring transaction generation from **per-user dashboard trigger** to a **daily Kubernetes CronJob** that calls a bearer-protected internal route processing **all** active definitions system-wide. Refactor `recurring-service` to `runAllDueRecurring()`, remove `POST /api/v1/recurring/run-due` and the dashboard side effect, add `RecurringDefinition.generationWarning` for archived-link skips (FR-011), and extend the Helm chart with scheduler values + CronJob template. Preserve FR-015/FR-025/FR-026 idempotency and two-month catch-up lookback unchanged from spec 002.

## Technical Context

**Language/Version**: TypeScript 5.x / Node.js 26 LTS (existing app); Helm 3 chart templates

**Primary Dependencies**: Next.js 15 App Router, Prisma, PostgreSQL, Auth.js (unchanged); Kubernetes CronJob v1; native Node `fetch` in CronJob pod command

**Storage**: PostgreSQL via Prisma — add nullable `RecurringDefinition.generationWarning`; no change to money fields or occurrence uniqueness

**Testing**: Vitest unit for warning sanitize/clear logic and scheduler secret layout (SR-002); integration for `runAllDueRecurring` idempotency, multi-user isolation, FR-025/FR-010/CR-002, archived-account warning, lookback limit, parallel internal route invokes; chart tests for CronJob render + secret validation; contract smoke confirms `/recurring/run-due` removed from public OpenAPI

**Target Platform**: Web app (browser) + Kubernetes deployment (existing Helm chart from spec 006)

**Project Type**: Next.js full-stack at repo root + Helm chart extension

**Performance Goals**: Daily batch completes within operator-tolerable window for personal-scale user counts (single-threaded loop acceptable v1); dashboard load MUST NOT invoke generation (SC-004)

**Constraints**: OIDC session unchanged for user APIs; `SCHEDULER_SECRET` never in client/logs; sub-hourly scheduling out of scope; catch-up limited to current + previous UTC month; end users cannot trigger generation

**Scale/Scope**: One internal route, one CronJob, one service refactor, one UI warning affordance, remove one public route + dashboard call

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — internal route bearer-only; user run-due removed; secret via K8s Secret + env; no cross-user leakage in global run (each tx still owner-scoped).
- **II. Mathematical Correctness**: PASS — generation reuses existing transaction create path; amounts remain bigint minor units; no new math.
- **III. Expense Data Integrity**: PASS — occurrence+transaction still created atomically in `$transaction`; idempotent unique `(definitionId, yearMonth)`; per-definition skip on archived refs does not abort whole batch.
- **IV. Verified Behavior**: PASS — integration tests for global run, idempotency, warning, lookback, auth denial; chart template tests; contract smoke.
- **V. Simplicity**: PASS — single generation path via `runAllDueRecurring`; CronJob calls existing app over ClusterIP; no in-process cron, no second worker image.

Post-design re-check: still PASS — see [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md).

## Project Structure

### Documentation (this feature)

```text
specs/015-recurring-background-scheduler/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── internal-scheduler-api.md
│   └── helm-scheduler-values.yaml
└── tasks.md             # /speckit-tasks — not created here
```

### Source Code (repository root)

```text
prisma/schema.prisma
prisma/migrations/…                    # generationWarning column

src/server/services/recurring-service.ts
  # extract processDueMonthsForDefinition
  # add runAllDueRecurring(now?)
  # set/clear generationWarning on skip/success
  # remove or deprecate runDueRecurring(userId) after test migration

src/server/api/serialize.ts            # generationWarning on ApiRecurring
src/lib/api-client.ts                  # type + UI consumer

app/api/internal/recurring/run-all/route.ts   # NEW: bearer SCHEDULER_SECRET
app/api/v1/recurring/run-due/route.ts       # DELETE

src/components/DashboardExtras.tsx     # remove run-due useEffect call
src/components/RecurringSettings.tsx   # show generationWarning banner per row

charts/tracker/
├── values.yaml                        # recurringScheduler section
├── values.schema.json                 # secret required when enabled
└── templates/
    ├── cronjob-recurring.yaml         # NEW
    ├── deployment.yaml                # SCHEDULER_SECRET env when configured
    └── secret-scheduler.yaml          # optional inline secret (dev)

.env.example                           # SCHEDULER_SECRET documented

specs/002-dashboard-household-recurring/contracts/openapi.yaml
  # remove /recurring/run-due (or superseded by contract test expectations)

tests/integration/recurring-scheduler.test.ts   # NEW
tests/integration/household-proxy-recurring.test.ts  # migrate to runAllDueRecurring
tests/chart/…                          # scheduler template cases
tests/contract/openapi-smoke.test.ts     # assert run-due gone
```

**Structure Decision**: Single Next.js app at repo root. Scheduler is **out-of-request-path** infrastructure: CronJob → in-cluster HTTP → same service layer as today. No new npm dependencies.

### Implementation order vs spec user stories

The spec numbers **US1** (scheduler) before **US2** (global run) by user-facing priority. Tasks intentionally implement **US2 → US1 → US3** so `runAllDueRecurring` exists before the CronJob/internal route, and the dashboard `run-due` fallback is removed only after the scheduler path is live. This does not change requirements—only delivery sequencing.

## Complexity Tracking

> No constitution violations requiring justification.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |

## Design Notes (Phase 1)

### Generation flow

```mermaid
sequenceDiagram
  participant CronJob
  participant App as NextJS_App
  participant Svc as recurring_service
  participant DB as PostgreSQL

  CronJob->>App: POST /api/internal/recurring/run-all
  Note over CronJob,App: Bearer SCHEDULER_SECRET
  App->>Svc: runAllDueRecurring(now)
  Svc->>DB: findMany active definitions
  loop each definition x month
    Svc->>DB: check occurrence / archived refs
    alt due and valid
      Svc->>DB: transaction + occurrence txn
      Svc->>DB: clear generationWarning
    else archived account/category
      Svc->>DB: set generationWarning
    end
  end
  Svc-->>App: counts
  App-->>CronJob: 200 JSON
```

### Key implementation rules

1. **Archived check** before create: if `account.archivedAt` or `category.archivedAt` non-null → set warning, skip month, increment `warningCount`, continue.
2. **Clear warning** on any successful occurrence create for that definition in the same run.
3. **Global query**: `where: { active: true, deletedAt: null }` — no user filter.
4. **Dashboard**: delete `apiFetch("/api/v1/recurring/run-due")` from `DashboardExtras`.
5. **Helm**: `recurringScheduler.concurrencyPolicy: Forbid` to reduce overlap (idempotency still enforced in DB).

### Verification matrix (analysis remediation)

| Requirement | Primary test task(s) |
|-------------|---------------------|
| FR-005 activate skip | T008 |
| FR-009 proxy attribution | T010 |
| FR-010 settlement stale | T032 |
| CR-002 balance FR-021 | T033 |
| SR-002 secret not in client | T037 |
| SR-003 cross-user isolation | T007 |
| SC-003 catch-up without login | T008 |
| SC-004 no dashboard generation cost | T022, T023 (removal; no perf benchmark) |
| Concurrent scheduler overlap | T034 |

See [contracts/internal-scheduler-api.md](./contracts/internal-scheduler-api.md) and [contracts/helm-scheduler-values.yaml](./contracts/helm-scheduler-values.yaml) for operator-facing contracts.
