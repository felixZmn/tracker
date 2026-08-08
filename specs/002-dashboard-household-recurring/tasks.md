---
description: "Task list for Dashboard, Household Overview & Recurring Transactions"
---

# Tasks: Dashboard, Household Overview & Recurring Transactions

**Input**: Design documents from `/specs/002-dashboard-household-recurring/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Mandatory for authz and monetary calculation (Tracker constitution). Included in stories that touch those areas.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Fullstack Next.js at repo root per plan.md: `app/`, `src/`, `prisma/`, `tests/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Extend the existing 001 app with 002 dependencies and contract reference

- [ ] T001 [P] Add `nodemailer` dependency and SMTP-related placeholders to `package.json` / `pnpm-lock.yaml` and document `SMTP_URL` (or host/port/user/pass) plus `APP_BASE_URL` in `.env.example`
- [ ] T002 [P] Merge or reference 002 OpenAPI deltas from `specs/002-dashboard-household-recurring/contracts/openapi.yaml` into contract-test loading path used under `tests/contract/`
- [ ] T003 [P] Add shared Zod helpers for optional negative `MoneyMinor`, `dayOfMonth` (1–31), and transfer payloads in `src/lib/schemas.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema + domain primitives required by multiple stories (balances, transfers, invites, recurring)

**⚠️ CRITICAL**: No user story work begins until this phase is complete

- [ ] T004 Extend Prisma models/enums in `prisma/schema.prisma`: `Account.openingBalanceMinor`; `TransactionType.transfer`; `Transaction.transferToAccountId` + nullable `categoryId` + optional `recurringOccurrenceId`; `HouseholdInvite` nullable `inviteeUserId`, `inviteeEmail`, `tokenHash`, `expiresAt`, email status fields; `RecurringDefinition` + `RecurringOccurrence`
- [ ] T005 Create and apply Prisma migration under `prisma/migrations/` for T004: default `openingBalanceMinor=0`; backfill `inviteeEmail` from invitee user; cancel pending invites that cannot be backfilled; cancel or re-token remaining pending per `data-model.md` migration rules
- [ ] T006 [P] Implement pure balance helpers (FR-021: income/expense/transfer legs + settlement in/out via `SettlementTransfer.fromUserId`/`toUserId`) in `src/server/domain/balance.ts`
- [ ] T007 [P] Implement pure recurring calendar-day helper (day 31 → last day of month, UTC) in `src/server/domain/recurring-schedule.ts`
- [ ] T008 [P] Implement mail adapter interface + nodemailer/console fallback in `src/server/mail/transport.ts`
- [ ] T009 [P] Add unit tests for balance formula (negative opening, voided exclusion, settlement payer outflow + receiver inflow, transfer in/out) in `tests/unit/balance.test.ts`
- [ ] T010 [P] Add unit tests for day-of-month mapping (31 in Feb, etc.) in `tests/unit/recurring-schedule.test.ts`
- [ ] T011 Make T009–T010 pass against `src/server/domain/balance.ts` and `src/server/domain/recurring-schedule.ts`

**Checkpoint**: Schema migrated; balance/schedule/mail primitives ready; user stories can proceed

---

## Phase 3: User Story 1 - Corrected Personal Sankey Cashflow (Priority: P1) 🎯 MVP

**Goal**: Personal Sankey shows incomes left → middle cashflow → expenses + leftover/shortfall with unclipped labels

**Independent Test**: Seed multi-income/expense month; verify node sides and readable labels; empty month empty-state

### Tests for User Story 1 (MANDATORY — money display path)

- [ ] T012 [P] [US1] Add unit tests in `tests/unit/sankey-layout.test.ts`: link builder maps incomes→middle→expenses/leftover exactly; shortfall is a right-side node; computed label bounding boxes stay inside chart width (SC-002)
- [ ] T013 [P] [US1] Confirm `GET /api/v1/dashboard/cashflow` still returns exact leftover = income − expense (exclude settlement/transfer) in `tests/integration/cashflow.test.ts` or extend existing cashflow coverage

### Implementation for User Story 1

- [ ] T014 [US1] Fix Sankey graph construction, shortfall-on-right, and padding/margins so labels are not clipped in `src/components/CashflowSankey.tsx`
- [ ] T015 [US1] Ensure empty-month UI shows empty state without broken diagram in `src/components/CashflowSankey.tsx` and `app/(app)/dashboard/page.tsx`
- [ ] T016 [US1] Extract or export Sankey layout helper used by T012 tests (e.g. `src/lib/sankey-layout.ts`) so padding/label bounds stay unit-testable from `src/components/CashflowSankey.tsx`

**Checkpoint**: US1 demoable — corrected personal Sankey

---

## Phase 4: User Story 2 - Household Indicator on Personal Transaction History (Priority: P1)

**Goal**: Personal transaction list shows a clear household/shared indicator

**Independent Test**: One personal + one household-tagged tx; only household (and settlement/shared) rows badged

### Tests for User Story 2

- [ ] T017 [P] [US2] Add integration/UI-oriented test or serializer assertion that list items expose `householdId` for badge logic in `tests/integration/transactions.test.ts`

### Implementation for User Story 2

- [ ] T018 [US2] Ensure `serializeTransaction` / list DTO includes `householdId` and type for badge rules in `src/server/api/serialize.ts`
- [ ] T019 [US2] Render shared/household (and settlement) indicator in `src/components/TransactionList.tsx`
- [ ] T020 [US2] Confirm dashboard list wiring still maps serialized fields in `app/(app)/dashboard/page.tsx`

**Checkpoint**: US2 demoable — household rows visually distinct

---

## Phase 5: User Story 3 - Account Opening Balance, Balances & Transfers (Priority: P1)

**Goal**: Opening balances, live dashboard balances, and same-user transfers with exact FR-021 math

**Independent Test**: Known opening + income/expense/transfer → balances match FR-021; total unchanged by transfer; Sankey excludes transfers

### Tests for User Story 3 (MANDATORY — money + authz)

- [ ] T021 [P] [US3] Unit tests for transfer net-zero and post-void balance restore across two accounts in `tests/unit/balance.test.ts`
- [ ] T022 [P] [US3] Integration tests for opening balance create/patch, balance endpoint, transfer owner-only rules, and void/delete restoring both balances in `tests/integration/balances-transfers.test.ts`
- [ ] T023 [P] [US3] Contract tests for `/accounts`, `/accounts/{id}`, `/transfers`, `/dashboard/balances` in `tests/contract/balances-transfers.contract.test.ts`
- [ ] T024 [P] [US3] Integration assertion that personal cashflow excludes transfer amounts in `tests/integration/cashflow.test.ts`

### Implementation for User Story 3

- [ ] T025 [US3] Extend account create/list/patch services for `openingBalanceMinor` and computed `currentBalanceMinor` in `src/server/services/account-service.ts` and `src/server/services/balance-service.ts`
- [ ] T026 [US3] Implement transfer create and owner void/delete (`voidedAt` on the single transfer row; FR-024) in `src/server/services/transfer-service.ts` and wire delete through `app/api/v1/transactions/[transactionId]/route.ts` or transfer-specific delete
- [ ] T027 [US3] Update `GET/POST /api/v1/accounts` and add `PATCH /api/v1/accounts/[accountId]/route.ts` for opening balance
- [ ] T028 [US3] Add `POST /api/v1/transfers/route.ts` and `GET /api/v1/dashboard/balances/route.ts`
- [ ] T029 [US3] Ensure cashflow service continues to query only income/expense types in `src/server/services/cashflow-service.ts`
- [ ] T030 [US3] Update account settings UI for opening balance (incl. negative) in `src/components/AccountSettings.tsx` and `app/(app)/settings/accounts/page.tsx`
- [ ] T031 [US3] Add dashboard balance list (live, ignores month) in `src/components/AccountBalanceList.tsx` and `app/(app)/dashboard/page.tsx`
- [ ] T032 [US3] Add transfer UI entry (dialog or form) in `src/components/TransferDialog.tsx` and wire into app shell/dashboard
- [ ] T033 [US3] Show transfer rows as distinct from income/expense in `src/components/TransactionList.tsx`

**Checkpoint**: US3 demoable — balances + transfers exact

---

## Phase 6: User Story 4 - Multi-Month Income vs Expense Bars (Priority: P2)

**Goal**: Personal dashboard bar chart for last N UTC months (default 6)

**Independent Test**: Three seeded months; bars match independent income/expense sums; zeros for missing side

### Tests for User Story 4 (MANDATORY — money)

- [ ] T034 [P] [US4] Unit/integration tests for trend window aggregation (exact minors; transfers and settlements excluded from income/expense bars) in `tests/integration/trends.test.ts`
- [ ] T035 [P] [US4] Contract test for `GET /dashboard/trends` in `tests/contract/trends.contract.test.ts`

### Implementation for User Story 4

- [ ] T036 [US4] Implement trend overview service in `src/server/services/trend-service.ts`
- [ ] T037 [US4] Add `GET /api/v1/dashboard/trends/route.ts`
- [ ] T038 [US4] Build bar chart component from server DTO in `src/components/IncomeExpenseBars.tsx`
- [ ] T039 [US4] Mount bars on personal dashboard in `app/(app)/dashboard/page.tsx`

**Checkpoint**: US4 demoable — personal trend bars

---

## Phase 7: User Story 5 - Household Dashboard with Who-Owes-Whom (Priority: P2)

**Goal**: Household-scoped Sankey + bars + live who-owes-whom with settlement status

**Independent Test**: Two members + household expenses; charts household-scoped; who-owes matches hand calc; non-member 403

### Tests for User Story 5 (MANDATORY — money + authz)

- [ ] T040 [P] [US5] Integration tests for household cashflow/trends/who-owes member-only access and exact obligations in `tests/integration/household-dashboard.test.ts`
- [ ] T041 [P] [US5] Contract tests for `/households/{id}/dashboard/*` in `tests/contract/household-dashboard.contract.test.ts`

### Implementation for User Story 5

- [ ] T042 [US5] Implement household-scoped cashflow/trend services aggregating by category name (empty-income months → shortfall) in `src/server/services/household-cashflow-service.ts` (or extend `cashflow-service.ts` / `trend-service.ts` with household filter)
- [ ] T043 [US5] Implement who-owes-whom preview (reuse settlement domain, no persist) in `src/server/services/who-owes-service.ts`
- [ ] T044 [US5] Add routes `app/api/v1/households/[householdId]/dashboard/cashflow/route.ts`, `.../trends/route.ts`, `.../who-owes-whom/route.ts`
- [ ] T045 [US5] Build household dashboard page with month switcher, Sankey, bars, who-owes panel in `app/(app)/households/[householdId]/dashboard/page.tsx`
- [ ] T046 [US5] Add navigation from households list to dashboard in `app/(app)/households/page.tsx` and/or `src/components/HouseholdPanel.tsx`
- [ ] T047 [US5] Render who-owes-whom + status (`live`/`active`/`stale`) in `src/components/WhoOwesWhomPanel.tsx`

**Checkpoint**: US5 demoable — household overview + live obligations

---

## Phase 8: User Story 6 - Invite Anyone by Email with Expiring Link (Priority: P2)

**Goal**: Invite any email; SMTP notification with 7-day token link; OIDC-only accept; expiry fail-closed

**Independent Test**: Invite never-seen email → pending + send attempt; expired token rejected; existing-user accept still works; non-member cannot invite

### Tests for User Story 6 (MANDATORY — authz + security)

- [ ] T048 [P] [US6] Integration tests for any-email invite, token accept, expiry 410, non-member deny in `tests/integration/invites-email.test.ts`
- [ ] T049 [P] [US6] Contract tests for invite create + token get/accept in `tests/contract/invites-email.contract.test.ts`
- [ ] T050 [P] [US6] Unit test that raw tokens are not stored (hash only) / email body has no session secrets in `tests/unit/invite-token.test.ts`

### Implementation for User Story 6

- [ ] T051 [US6] Refactor invite service for email-any, token hash, expiresAt (+7d), mail send status in `src/server/services/invite-service.ts`
- [ ] T052 [US6] Update `POST /api/v1/households/[householdId]/invites/route.ts` for any-email behavior
- [ ] T053 [US6] Add `GET/POST app/api/v1/invites/token/[token]/route.ts` and `.../accept/route.ts`
- [ ] T054 [US6] Build invite landing page requiring OIDC then accept UI in `app/(app)/invites/[token]/page.tsx` (or auth-gated route under `app/`)
- [ ] T055 [US6] Update household invite UI copy/flow for any email in `src/components/HouseholdPanel.tsx`
- [ ] T056 [US6] Keep legacy invite-id accept path for invites with bound `inviteeUserId`/`inviteeEmail` match in `app/api/v1/invites/[inviteId]/accept/route.ts`; token route remains primary for new email invites per `data-model.md`

**Checkpoint**: US6 demoable — email invite + expiry

---

## Phase 9: User Story 7 - Recurring Transactions (Priority: P3)

**Goal**: Monthly calendar-day recurring income/expense (personal + household), indefinite until disable/delete, idempotent generation

**Independent Test**: Monthly personal recurring expense generates once per month; rerun no duplicate; disable stops future; day 31 maps to last day

### Tests for User Story 7 (MANDATORY — money + authz)

- [ ] T057 [P] [US7] Unit tests for generation rules in `tests/unit/recurring-generate.test.ts`: idempotency, FR-025 skip on late create/activate, FR-026 catch-up when already active
- [ ] T058 [P] [US7] Integration tests for CRUD, run-due idempotency, income+expense kinds, owner-only personal recurring, and any-active-member edit/disable of household recurring (non-member denied) in `tests/integration/recurring.test.ts`
- [ ] T059 [P] [US7] Contract tests for `/recurring` and `/recurring/run-due` in `tests/contract/recurring.contract.test.ts`

### Implementation for User Story 7

- [ ] T060 [US7] Implement recurring definition CRUD + soft delete/disable with SR-004 authz (owner-only personal; any active household member for household-scoped) in `src/server/services/recurring-service.ts`
- [ ] T061 [US7] Implement idempotent `runDueRecurring` in `src/server/services/recurring-service.ts` (FR-025 create/activate skip; FR-026 catch-up for months already active on occurrence date; limited lookback OK)
- [ ] T062 [US7] Add API routes under `app/api/v1/recurring/route.ts`, `app/api/v1/recurring/[definitionId]/route.ts`, `app/api/v1/recurring/run-due/route.ts`
- [ ] T063 [US7] Trigger due generation on dashboard load (and/or settings) via service call from `app/(app)/dashboard/page.tsx`
- [ ] T064 [US7] Build recurring management UI in `src/components/RecurringSettings.tsx` and `app/(app)/settings/recurring/page.tsx`
- [ ] T065 [US7] Link recurring settings from profile/settings nav in `app/(app)/settings/page.tsx`

**Checkpoint**: US7 demoable — recurring income/expense monthly

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: Cross-story hardening and quickstart validation

- [ ] T066 [P] Extend Playwright smoke for balances visible on dashboard and household dashboard navigation in `tests/e2e/dashboard-002.spec.ts`
- [ ] T067 Reconcile personal + household Sankey leftover and trend totals against fixture sums in `tests/integration/` (add or extend)
- [ ] T068 Security pass: invite tokens hashed, authz on household dashboard/recurring/transfers, no secrets in mail/logs — review `src/server/services/invite-service.ts` and related routes
- [ ] T069 [P] Update user-facing copy for transfer vs income/expense and invite expiry in UI components under `src/components/`
- [ ] T070 Run validation scenarios from `specs/002-dashboard-household-recurring/quickstart.md` (include SC-002 visual check that Sankey labels are unclipped) and fix gaps
- [ ] T071 [P] Ensure `pnpm test:unit`, `pnpm test:integration`, and `pnpm test:contract` pass for 002 coverage

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Start immediately
- **Foundational (Phase 2)**: Depends on Setup — **BLOCKS** all user stories
- **US1–US2 (P1 UI)**: After Foundational; can proceed in parallel with each other
- **US3 (P1 money)**: After Foundational; may proceed in parallel with US1/US2 (schema already includes transfer/opening fields)
- **US4 (P2)**: After Foundational; best after US1 Sankey fix for consistent dashboard UX
- **US5 (P2)**: After Foundational; benefits from US1 Sankey + US4 trend components reuse
- **US6 (P2)**: After Foundational (invite schema + mail)
- **US7 (P3)**: After Foundational; benefits from stable transaction create path (001 + US3 types)
- **Polish**: After desired stories complete

### User Story Dependencies

- **US1**: No dependency on other 002 stories
- **US2**: No dependency on other 002 stories
- **US3**: No dependency on US1/US2 (independent); transfers must stay excluded from US1 cashflow queries
- **US4**: Independent API; UI mounts beside US1 Sankey
- **US5**: Reuses Sankey/Bars components from US1/US4; who-owes independent of US6
- **US6**: Independent of dashboard chart stories
- **US7**: Independent; generation uses transaction service

### Parallel Opportunities

- T001–T003 in parallel
- T006–T010 in parallel after T005
- After Phase 2: US1, US2, US3, US6 can start in parallel (different primary files)
- US4/US5 after shared chart components stabilize
- All `[P]` tests within a story in parallel

---

## Parallel Example: User Story 3

```bash
# Tests in parallel:
Task: "Unit tests for transfer net-zero in tests/unit/balance.test.ts"
Task: "Integration tests in tests/integration/balances-transfers.test.ts"
Task: "Contract tests in tests/contract/balances-transfers.contract.test.ts"

# Then services → routes → UI sequentially where files overlap
```

## Parallel Example: User Story 5

```bash
Task: "Integration tests in tests/integration/household-dashboard.test.ts"
Task: "Contract tests in tests/contract/household-dashboard.contract.test.ts"
# Then household services/routes, then dashboard page + WhoOwesWhomPanel
```

---

## Implementation Strategy

### MVP First (US1 only)

1. Complete Phase 1–2
2. Complete Phase 3 (US1 Sankey)
3. **STOP and VALIDATE** independent Sankey test
4. Demo corrected cashflow overview

### Suggested early increment (P1 bundle)

US1 + US2 + US3 → corrected dashboard with badges and real balances/transfers

### Incremental Delivery

1. Setup + Foundational  
2. US1 → validate  
3. US2 → validate  
4. US3 → validate (balances/transfers)  
5. US4 → validate (bars)  
6. US5 → validate (household dashboard)  
7. US6 → validate (email invites)  
8. US7 → validate (recurring)  
9. Polish + quickstart

### Parallel Team Strategy

- Dev A: US1 → US4 → shared chart polish  
- Dev B: US3 balances/transfers  
- Dev C: US6 invites + mail  
- Dev D: US5 household dashboard (after chart components exist)  
- Dev E: US7 recurring  

---

## Notes

- [P] = different files, no incomplete dependencies
- Story labels map to spec user stories US1–US7
- Money assertions must be exact minor units; never floats
- Verify failing tests before implementation for money/authz tasks
- Commit after each task or logical group
- Stop at checkpoints to validate stories independently
