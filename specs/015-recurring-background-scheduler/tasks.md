---
description: "Task list for Recurring Background Scheduler"
---

# Tasks: Recurring Background Scheduler

**Input**: Design documents from `/specs/015-recurring-background-scheduler/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Mandatory per Tracker constitution — internal route authz (SR-001/SC-006), exact transaction amounts (CR-001/SC-005), idempotency (SC-002), and integration coverage per plan.

**Organization**: Tasks grouped by user story for independent implementation and testing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: User story label (US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Fullstack Next.js at repo root per plan.md: `app/`, `src/`, `prisma/`, `charts/`, `tests/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Environment and contract alignment before schema/service work

- [ ] T001 [P] Document `SCHEDULER_SECRET` in `.env.example` with comment that it authorizes `POST /api/internal/recurring/run-all` per [contracts/internal-scheduler-api.md](./contracts/internal-scheduler-api.md)
- [ ] T002 [P] Add failing contract smoke assertion in `tests/contract/openapi-smoke.test.ts` that public OpenAPI no longer documents `POST /recurring/run-due` (route removed in US3; test written early, passes after T027)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema, service extraction, shared auth helper — blocks all user stories

**⚠️ CRITICAL**: No user story work begins until this phase is complete

- [ ] T003 Add nullable `RecurringDefinition.generationWarning` (`String?`) in `prisma/schema.prisma` per [data-model.md](./data-model.md); generate and apply Prisma migration
- [ ] T004 [P] Add `requireSchedulerBearer()` helper in `src/server/auth/scheduler-auth.ts` (validate `Authorization: Bearer` against `process.env.SCHEDULER_SECRET`; 401 on mismatch; 503 when secret unset in production) per [contracts/internal-scheduler-api.md](./contracts/internal-scheduler-api.md)
- [ ] T005 Refactor `src/server/services/recurring-service.ts`: extract shared `processDueMonthsForDefinition(definition, now, db)` from existing `runDueRecurring` loop (preserve FR-025/FR-026 logic from `src/server/domain/recurring-schedule.ts`); keep behavior identical for a single definition
- [ ] T006 Extend `serializeRecurring` in `src/server/api/serialize.ts` and `ApiRecurringDefinition` in `src/lib/api-client.ts` with `generationWarning: string | null`

**Checkpoint**: Schema + shared generation primitive + serialize DTO ready

---

## Phase 3: User Story 2 - All Users Covered in One Scheduled Run (Priority: P1)

**Goal**: `runAllDueRecurring()` evaluates every active definition system-wide; sets/clears `generationWarning` on archived-link skips; idempotent occurrence creation.

**Independent Test**: Two users with due recurring defs → one `runAllDueRecurring()` call creates both transactions exactly once; archived account sets warning without blocking other users.

### Tests for User Story 2 (MANDATORY — authz + money math) ⚠️

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation.**

- [ ] T007 [P] [US2] Integration tests in `tests/integration/recurring-scheduler.test.ts`: two unrelated users with due defs → `runAllDueRecurring(now)` creates one tx each (SC-001); second call returns `{ createdCount: 0 }` (SC-002); generated `amountMinor` matches definition exactly (SC-005); user A's `listRecurringDefinitions` / tx lists never expose user B's defs or warnings (SR-003)
- [ ] T008 [P] [US2] Extend `tests/integration/recurring-scheduler.test.ts`: household recurring for member who never logged in still generated; disabled/deleted defs skipped; lookback limited to current + previous UTC month — third month not backfilled (FR-006); definition activated mid-month after occurrence day passed → no current-month tx, first tx next month (FR-025); simulate successive daily `runAllDueRecurring` calls across a two-month fixture window so all due months inside lookback are created without user login (SC-003)
- [ ] T009 [P] [US2] Extend `tests/integration/recurring-scheduler.test.ts`: archived account → `generationWarning` set, no tx created, other user's def still processes (FR-011, SC-007); un-archive + rerun clears warning after success
- [ ] T010 [P] [US2] Migrate `tests/integration/household-proxy-recurring.test.ts` from `runDueRecurring(userId)` to `runAllDueRecurring()`; assert generated tx preserves proxy attribution fields (`createdViaProxy`, owner vs actor) per FR-009
- [ ] T032 [P] [US2] Extend `tests/integration/recurring-scheduler.test.ts`: after household recurring generation, settlement preview for that household/month is marked stale (or equivalent existing settlement-service signal) per FR-010
- [ ] T033 [P] [US2] Extend `tests/integration/recurring-scheduler.test.ts`: after `runAllDueRecurring`, account `currentBalanceMinor` from dashboard balance logic matches FR-021 independent summation for fixture data (CR-002)

### Implementation for User Story 2

- [ ] T011 [US2] Implement `runAllDueRecurring(now?)` in `src/server/services/recurring-service.ts`: query all `active: true, deletedAt: null` definitions; call `processDueMonthsForDefinition` for each; return `{ createdCount, skippedCount, warningCount }`; archived account/category → set sanitized `generationWarning` and continue; successful create → clear `generationWarning`
- [ ] T012 [US2] Show `generationWarning` banner per row in `src/components/RecurringSettings.tsx` when non-null (FR-011)
- [ ] T013 [US2] Make T007–T010, T032, and T033 pass against `src/server/services/recurring-service.ts`

**Checkpoint**: Global generation + warning UX work without CronJob or dashboard changes

---

## Phase 4: User Story 1 - Recurring Transactions Without Visiting the App (Priority: P1) 🎯 MVP

**Goal**: Deployed environments run generation daily via Kubernetes CronJob calling bearer-protected internal route (no user login).

**Independent Test**: CronJob template renders; `curl` with valid bearer to internal route returns 200 + counts; due txs appear without dashboard visit.

### Tests for User Story 1 (MANDATORY — authz) ⚠️

- [ ] T014 [P] [US1] Integration tests in `tests/integration/recurring-scheduler.test.ts` (or `tests/integration/recurring-scheduler-route.test.ts`): `POST /api/internal/recurring/run-all` with valid bearer → 200 + counts; missing/invalid bearer → 401 (SC-006, SR-001)
- [ ] T034 [P] [US1] Extend `tests/integration/recurring-scheduler.test.ts`: two parallel `POST /api/internal/recurring/run-all` requests with valid bearer for the same due def/month → exactly one occurrence row (edge-case overlap / SC-002)
- [ ] T015 [P] [US1] Chart tests in `tests/chart/recurring-scheduler.test.ts`: `helm template` with `recurringScheduler.enabled=true` emits CronJob with schedule `0 5 * * *`; enabled without secret source fails schema/template validation per [contracts/helm-scheduler-values.yaml](./contracts/helm-scheduler-values.yaml)

### Implementation for User Story 1

- [ ] T016 [US1] Add `POST` handler in `app/api/internal/recurring/run-all/route.ts` calling `requireSchedulerBearer()` then `runAllDueRecurring()` per [contracts/internal-scheduler-api.md](./contracts/internal-scheduler-api.md)
- [ ] T017 [P] [US1] Add `recurringScheduler` defaults to `charts/tracker/values.yaml` and validation rules to `charts/tracker/values.schema.json` per [contracts/helm-scheduler-values.yaml](./contracts/helm-scheduler-values.yaml)
- [ ] T018 [P] [US1] Add `charts/tracker/templates/cronjob-recurring.yaml` (same image, Node `fetch` POST to in-cluster Service with bearer from secret; `concurrencyPolicy: Forbid`)
- [ ] T019 [P] [US1] Add optional `charts/tracker/templates/secret-scheduler.yaml` and wire `SCHEDULER_SECRET` env into `charts/tracker/templates/deployment.yaml` when scheduler secret configured
- [ ] T020 [US1] Add Helm helper snippets in `charts/tracker/templates/_helpers.tpl` for scheduler secret name/key if needed
- [ ] T021 [US1] Make T014, T034, and T015 pass

**Checkpoint**: MVP — production can schedule daily global generation (US1 + US2 complete)

---

## Phase 5: User Story 3 - Dashboard No Longer Triggers Generation (Priority: P2)

**Goal**: Remove all user-facing generation paths; dashboard load has no recurring side effects.

**Independent Test**: Due def exists, load dashboard → no tx; internal route still works; old run-due endpoint gone.

### Tests for User Story 3 (MANDATORY — authz) ⚠️

- [ ] T022 [P] [US3] Integration tests in `tests/integration/recurring-scheduler.test.ts`: with due def and **no** `runAllDueRecurring` / internal route call, invoke the same server loaders the dashboard uses (`listRecurringDefinitions` + dashboard balance fetch path, e.g. existing dashboard balance service used by `app/api/v1/dashboard/balances/route.ts`) and assert occurrence count unchanged (FR-007, SC-004); `POST /api/v1/recurring/run-due` returns 404 (FR-008)
- [ ] T035 [P] [US3] Integration test in `tests/integration/recurring-scheduler.test.ts`: invoke recurring settings list path (`listRecurringDefinitions` for owner) with due def pending — no occurrence created (US3 scenario 3 / FR-007)

### Implementation for User Story 3

- [ ] T023 [US3] Remove `apiFetch("/api/v1/recurring/run-due")` from `src/components/DashboardExtras.tsx` (SC-004)
- [ ] T024 [US3] Delete `app/api/v1/recurring/run-due/route.ts`
- [ ] T025 [US3] Remove `/recurring/run-due` from `specs/002-dashboard-household-recurring/contracts/openapi.yaml` and any recurring contract tests referencing it
- [ ] T026 [US3] Remove unused `runDueRecurring(userId)` export from `src/server/services/recurring-service.ts` if no callers remain (or keep thin wrapper for tests only — prefer full removal)
- [ ] T027 [US3] Make T022, T035, and T002 pass

**Checkpoint**: Single generation path — scheduler only in prod; no dashboard trigger

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Docs, quickstart validation, release hygiene

- [ ] T028 [P] Update `specs/002-dashboard-household-recurring/quickstart.md` recurring step to reference internal scheduler route instead of run-due/dashboard
- [ ] T029 [P] Add scheduler install notes to `README.md` (Helm `recurringScheduler.enabled`, secret requirement, local `curl` example from [quickstart.md](./quickstart.md))
- [ ] T030 Run full validation from [quickstart.md](./quickstart.md): unit schedule + scheduler-auth-layout tests, integration scheduler suite (T007–T010, T022, T032–T035), chart tests, contract smoke, `pnpm recurring:run` or bearer curl
- [ ] T031 [P] Extend `tests/chart/helm-template-matrix.sh` (if used in CI) to include scheduler-enabled variant
- [ ] T036 [P] Add `pnpm recurring:run` script in `package.json` and `scripts/recurring-run-dev.mjs` that POSTs to local internal route with `SCHEDULER_SECRET` from env (operator dev trigger per research R6); document in [quickstart.md](./quickstart.md)
- [ ] T037 [P] Add layout/unit test in `tests/unit/scheduler-auth-layout.test.ts`: no `NEXT_PUBLIC_*` scheduler secret; `src/` and `app/` contain no client-side `SCHEDULER_SECRET` references (SR-002)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Setup — **blocks all user stories**
- **US2 (Phase 3)**: Depends on Foundational — core service logic
- **US1 (Phase 4)**: Depends on US2 (`runAllDueRecurring` must exist before internal route)
- **US3 (Phase 5)**: Depends on US1 (scheduler path live before removing fallback run-due)
- **Polish (Phase 6)**: Depends on US1–US3

### User Story Dependencies

```text
Foundational → US2 (global run) → US1 (CronJob + route) → US3 (remove dashboard/run-due)
```

- **US2 (P1)**: Service-layer global generation — no CronJob required to test via direct service call
- **US1 (P1)**: Scheduling infrastructure — requires US2
- **US3 (P2)**: Cleanup — requires US1 so users are not left without any generation path in deployed envs

### Parallel Opportunities

- T001 ∥ T002 (Setup)
- T004 ∥ T003 (after T003 migration, T004 can parallel with T005 if different files — T004 parallel with T003 ok)
- T007 ∥ T008 ∥ T009 ∥ T010 ∥ T032 ∥ T033 (US2 tests, same file — can be one PR writing all failing tests)
- T034 ∥ T015 (US1 tests, different files)
- T035 ∥ T022 (US3 tests, same file)
- T036 ∥ T037 (Polish/dev tooling)
- T017 ∥ T018 ∥ T019 (Helm templates, different files)
- T028 ∥ T029 (docs)

---

## Parallel Example: User Story 2

```bash
# Failing integration tests first (same file, sequential authoring ok):
tests/integration/recurring-scheduler.test.ts  # T007–T009, T032–T033, T022, T034–T035
tests/integration/household-proxy-recurring.test.ts  # T010

# Then implement service + UI:
src/server/services/recurring-service.ts  # T011
src/components/RecurringSettings.tsx      # T012
```

---

## Implementation Strategy

### MVP First (US2 + US1)

1. Phase 1 Setup + Phase 2 Foundational
2. Phase 3 US2 — `runAllDueRecurring` + tests (proves global generation locally via service/tests)
3. Phase 4 US1 — internal route + Helm CronJob
4. **STOP and VALIDATE** — quickstart steps 2–4, 7
5. Phase 5 US3 — remove dashboard/run-due fallback
6. Phase 6 Polish

### Incremental Delivery

| Increment | Delivers | Validate |
|-----------|----------|----------|
| Foundational + US2 | Global generation + warnings | `pnpm test:integration tests/integration/recurring-scheduler.test.ts` |
| + US1 | Scheduled production runs | Helm template test + bearer curl |
| + US3 | No user-triggered generation | Integration T022/T035 + run-due 404 |
| Polish | Operator docs | full quickstart |

---

## Notes

- Total tasks: **37** (T001–T037)
- US1: **9** tasks (T014–T021, T034) | US2: **9** tasks (T007–T013, T032–T033) | US3: **7** tasks (T022–T027, T035)
- **Spec story order vs task phases**: spec lists US1 (scheduler) before US2 (global run); tasks implement **US2 → US1 → US3** so service logic exists before CronJob and before removing dashboard fallback (see plan.md).
- **SC-004**: satisfied by removing dashboard `run-due` side effect (T023); no perf benchmark required for v1.
- Do not add in-process `node-cron` (rejected in [research.md](./research.md))
- Preserve FR-025/FR-026 semantics; do not widen catch-up beyond two UTC months
- `SCHEDULER_SECRET` must never appear in client bundles or user-visible errors (T037 guards SR-002)
