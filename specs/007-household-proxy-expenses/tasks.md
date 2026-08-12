---
description: "Task list for Household Proxy Expenses"
---

# Tasks: Household Proxy Expenses

**Input**: Design documents from `/specs/007-household-proxy-expenses/`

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

**Purpose**: Wire 007 contracts and Zod shapes into the existing app without schema changes yet

- [ ] T001 [P] Reference 007 OpenAPI deltas from `specs/007-household-proxy-expenses/contracts/openapi.yaml` in the contract-test loading path used under `tests/contract/` (extend `tests/contract/openapi-smoke.test.ts` for new paths/schemas)
- [ ] T002 [P] Extend Zod request/response helpers for `ownerUserId`, `createdViaProxy`, and attribution fields in `src/lib/schemas.ts` (or existing transaction/recurring schema module)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema + shared authz predicates required by all user stories

**⚠️ CRITICAL**: No user story work begins until this phase is complete

- [ ] T003 Extend Prisma models in `prisma/schema.prisma`: on `Transaction` add `createdByUserId`, `updatedByUserId`, `createdViaProxy` (default false) with User relations; on `RecurringDefinition` add `createdByUserId`, `updatedByUserId` with User relations (align `onDelete` with existing Restrict pattern for creators)
- [ ] T004 Create and apply Prisma migration under `prisma/migrations/` for T003: backfill `Transaction.createdByUserId`/`updatedByUserId` = `userId`, `createdViaProxy=false`; backfill `RecurringDefinition.createdByUserId`/`updatedByUserId` = `userId`
- [ ] T005 Implement shared membership + shared-list predicates in `src/server/services/household-proxy-authz.ts` (`assertActiveCoMembers`, `canSharedListMutateTransaction` per research.md §2)
- [ ] T006 [P] Add unit tests for shared-list predicates (household-tagged allow, proxy-created allow after untag, self-entered personal deny, non-co-member deny) in `tests/unit/household-proxy-authz.test.ts`
- [ ] T007 Make T006 pass against `src/server/services/household-proxy-authz.ts`
- [ ] T008 Extend transaction/recurring serializers to emit `userId`, `createdByUserId`, `updatedByUserId`, `createdViaProxy`, and optional `owner`/`recordedBy`/`lastUpdatedBy` attribution objects in `src/server/api/serialize.ts`

**Checkpoint**: Schema migrated; authz helper tested; serializers ready; user stories can proceed

---

## Phase 3: User Story 1 - Record a Household Expense for Another Member (Priority: P1) 🎯 MVP

**Goal**: Active member A can create a household-tagged expense owned by co-member B; balances/settlement treat B as payer; untagged/income proxy denied

**Independent Test**: Two active members; A creates household expense for B → appears on B’s list/balance, not as A’s spend; untagged create for B rejected

### Tests for User Story 1 (MANDATORY — authz + money) ⚠️

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation.**
> Money assertions MUST be exact. Authz tests MUST prove denied cross-user access.

- [ ] T009 [P] [US1] Integration tests for proxy create happy path + denials (no householdId, income for other, wrong account owner, non-member) with exact balance delta in `tests/integration/household-proxy-expenses.test.ts`
- [ ] T010 [P] [US1] Integration assertion that who-owes-whom / settlement treats designated owner B as payer of proxy household expense (not recorder A) in `tests/integration/household-proxy-expenses.test.ts` or extend settlement fixtures
- [ ] T011 [P] [US1] Contract/Zod smoke that `TransactionCreate` accepts `ownerUserId` and response includes attribution fields per `specs/007-household-proxy-expenses/contracts/openapi.yaml` in `tests/contract/`

### Implementation for User Story 1

- [ ] T012 [US1] Extend `createTransaction` in `src/server/services/transaction-service.ts` to accept `ownerUserId`, enforce proxy rules (expense + householdId + active co-members + owner’s account/category), set `userId`/`createdByUserId`/`updatedByUserId`/`createdViaProxy`
- [ ] T013 [US1] Wire `ownerUserId` through `POST` handler validation in `app/api/v1/transactions/route.ts`
- [ ] T014 [US1] Implement co-member account/category list endpoints in `app/api/v1/households/[householdId]/members/[userId]/accounts/route.ts` and `.../categories/route.ts` (service helpers under `src/server/services/`) gated by active co-membership
- [ ] T015 [US1] Update `src/components/AddTransactionDialog.tsx` to show “Expense for” member picker when household selected, load co-member accounts/categories, and submit `ownerUserId`
- [ ] T016 [US1] Make T009–T011 pass against transaction-service and API routes

**Checkpoint**: US1 demoable — proxy create works end-to-end

---

## Phase 4: User Story 2 - Correct or Remove a Shared-List Expense (Priority: P1)

**Goal**: Co-members can edit/void household-tagged or proxy-created expenses of each other (API + UI); self-entered personal untagged remain owner-only; `updatedByUserId` set on mutate; untag warns that the line leaves household views

**Independent Test**: Seed household-tagged + self-entered personal for B; A can mutate household-tagged from UI; personal denied; untag shows warning

### Tests for User Story 2 (MANDATORY — authz + money) ⚠️

- [ ] T017 [P] [US2] Integration tests for shared-list PATCH/void allow (household-tagged, proxy-created including after untag) and deny (self-entered personal, non-co-member) with exact balance updates in `tests/integration/household-proxy-expenses.test.ts`
- [ ] T018 [P] [US2] Assert settled-month stale rules still apply when co-member mutates household expense in `tests/integration/household-proxy-expenses.test.ts` or existing settlement tests

### Implementation for User Story 2

- [ ] T019 [US2] Replace owner-only filter on update/void in `src/server/services/transaction-service.ts` with `canSharedListMutateTransaction` (or owner); always set `updatedByUserId`; keep account/category ownership checks against designated owner when those fields change
- [ ] T020 [US2] Ensure `PATCH`/`DELETE` in `app/api/v1/transactions/[transactionId]/route.ts` surface 403 for shared-list denials
- [ ] T021 [US2] Allow GET-by-id for session user who is owner **or** who passes shared-list mutate rules (same gate as PATCH/DELETE—no broader list) in `src/server/services/transaction-service.ts` and `app/api/v1/transactions/[transactionId]/route.ts`
- [ ] T022 [US2] Enable edit/void actions in `src/components/TransactionList.tsx` (and household transaction views that reuse it) for rows the session user may shared-list-mutate, loading detail via GET-by-id and saving via PATCH/DELETE
- [ ] T023 [US2] When the edit UI removes `householdId`, show a confirmation warning that the expense will leave household views (FR-016) before save—in the transaction edit dialog used by `src/components/AddTransactionDialog.tsx` or dedicated edit component
- [ ] T024 [US2] Make T017–T018 pass; manually confirm T022–T023 against US2 acceptance scenarios

**Checkpoint**: US2 demoable — shared-list corrections work in UI; private personal protected; untag warned

---

## Phase 5: User Story 3 - Recurring Expenses for Self or Another Member (Priority: P1)

**Goal**: Household recurring **expense** definitions can designate self or another active member; generation posts to that owner; leave auto-disables; co-members can CRUD; past occurrences not rewritten

**Independent Test**: A creates household recurring expense for B; run-due creates one B-owned expense; patch owner/amount leaves past txs unchanged; B leaves → definition inactive

### Tests for User Story 3 (MANDATORY — authz + money) ⚠️

- [ ] T025 [P] [US3] Integration tests: create/patch household recurring with `ownerUserId=B`, idempotent generation onto B’s account, non-member denied; after an occurrence exists, patch designated owner and/or amount and assert prior generated transaction rows are unchanged (FR-007) in `tests/integration/household-proxy-recurring.test.ts`
- [ ] T026 [P] [US3] Integration test: leave/remove membership auto-disables recurring defs where `userId` is leaving member and `householdId` matches in `tests/integration/household-proxy-recurring.test.ts` (extend leave path coverage)

### Implementation for User Story 3

- [ ] T027 [US3] Extend create/patch in `src/server/services/recurring-service.ts` to accept `ownerUserId` for household-scoped `kind=expense`, validate account/category against designated owner, set attribution fields; keep personal defs owner-only; ensure patch does not rewrite past `RecurringOccurrence` / transaction rows
- [ ] T028 [US3] On generation in `src/server/services/recurring-service.ts`, create transactions with `userId=definition.userId`, attribution/`createdViaProxy` per data-model.md
- [ ] T029 [US3] In `src/server/services/membership-service.ts` leave/remove path, within same DB transaction set `active=false` on matching household recurring definitions (FR-014)
- [ ] T030 [US3] Wire `ownerUserId` through `app/api/v1/recurring/route.ts` and `app/api/v1/recurring/[definitionId]/route.ts`
- [ ] T031 [US3] Update `src/components/RecurringSettings.tsx` (and/or household recurring UI) to support household scope + designated owner picker for expenses using co-member account/category endpoints
- [ ] T032 [US3] Make T025–T026 pass

**Checkpoint**: US3 demoable — recurring for others + leave auto-disable + FR-007

---

## Phase 6: User Story 4 - Clear Attribution When Someone Else Put It On the List (Priority: P2)

**Goal**: UI shows designated owner vs recorder / last actor for proxy and shared-list-edited expenses (and recurring defs where relevant)

**Independent Test**: A creates expense for B; detail shows owner B and recorded-by A; self-entered shows no false proxy

### Tests for User Story 4

- [ ] T033 [P] [US4] Serializer/unit or component test that attribution objects map correctly when `createdViaProxy` true vs false in `tests/unit/serialize-attribution.test.ts` or extend serialize coverage

### Implementation for User Story 4

- [ ] T034 [US4] Surface designated owner vs recorded-by (and last updated-by when different) in `src/components/TransactionList.tsx` and any transaction detail/edit UI used from household or personal views
- [ ] T035 [US4] Show designated owner vs creator on household recurring rows in `src/components/RecurringSettings.tsx` (or household recurring list)
- [ ] T036 [US4] Make T033 pass; spot-check quickstart scenario 7

**Checkpoint**: US4 demoable — attribution visible without changing ownership

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Contract alignment, regression safety, quickstart validation

- [ ] T037 [P] Extend `tests/contract/openapi-smoke.test.ts` (and Zod mirrors if present) for co-member accounts/categories paths, GET-by-id shared-list gate wording, and attribution required fields (completes T001 coverage for remaining 007 paths)
- [ ] T038 [P] Confirm former-member cannot proxy after leave (extend `tests/integration/household-former-member.test.ts` or proxy suite)
- [ ] T039 [P] Add Playwright smoke: as member A, create household expense for B via Add Transaction “for member” picker in `tests/e2e/` (or existing Playwright suite path)
- [ ] T040 Run through `specs/007-household-proxy-expenses/quickstart.md` scenarios (including untag warning) and fix any gaps
- [ ] T041 Security pass: grep/review that list endpoints still do not return another user’s full personal (untagged) ledger; only co-member account/category summaries and shared-list GET/mutate-by-id. Do **not** add a notification subsystem (FR-015).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Setup — **BLOCKS** all user stories
- **US1 (Phase 3)**: Depends on Foundational — MVP
- **US2 (Phase 4)**: Depends on Foundational; naturally builds on US1 create path but independently testable with seeded txs; UI (T022–T023) depends on T019–T021
- **US3 (Phase 5)**: Depends on Foundational; uses same co-member account/category endpoints as US1 (T014) — prefer after US1 or duplicate minimal lookup if parallelizing
- **US4 (Phase 6)**: Depends on serializers (T008) and ideally US1–US3 data paths for realistic UI
- **Polish (Phase 7)**: After desired stories complete

### User Story Dependencies

- **User Story 1 (P1)**: After Phase 2 — no story dependencies
- **User Story 2 (P1)**: After Phase 2 — uses authz helper; UI after API gates
- **User Story 3 (P1)**: After Phase 2 — ideally after T014 co-member lookups
- **User Story 4 (P2)**: After T008 + at least US1 create path for demo data

### Within Each User Story

- Tests FIRST (fail), then service, then API, then UI
- Exact money + authz assertions required for US1–US3

### Parallel Opportunities

- T001–T002 in parallel (Setup)
- T006 unit tests can be drafted alongside T005
- T009–T011 in parallel once foundational done
- T017–T018 in parallel
- T025–T026 in parallel
- US2 can proceed in parallel with US1 UI (T015) if service create exists
- T037–T039 in parallel during polish

---

## Parallel Example: User Story 1

```bash
# After Phase 2, launch US1 tests together:
Task: "Integration tests for proxy create in tests/integration/household-proxy-expenses.test.ts"
Task: "Settlement payer attribution assertion in tests/integration/household-proxy-expenses.test.ts"
Task: "Contract/Zod smoke for ownerUserId in tests/contract/"

# After failing tests, implement service then API then UI sequentially:
Task: "Extend createTransaction in src/server/services/transaction-service.ts"
Task: "Wire POST app/api/v1/transactions/route.ts"
Task: "Co-member accounts/categories routes under app/api/v1/households/..."
Task: "AddTransactionDialog owner picker in src/components/AddTransactionDialog.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL)
3. Complete Phase 3: User Story 1 (API + dialog)
4. **STOP and VALIDATE** against quickstart scenarios 1–2 and 4
5. Demo “put it on the list for me”

### Incremental Delivery

1. Setup + Foundational → foundation ready
2. US1 → proxy create MVP
3. US2 → shared-list edit/void (API + UI + untag warning)
4. US3 → recurring for others + leave auto-disable + FR-007
5. US4 → attribution UI polish
6. Polish → Playwright + quickstart full pass

### Parallel Team Strategy

1. Team completes Setup + Foundational together
2. Then:
   - Dev A: US1 service/API
   - Dev B: US2 shared-list mutate + UI (seeded fixtures)
   - Dev C: US3 recurring + membership hook (after T014 or with stubbed lookups)
3. US4 UI after serializers stable

---

## Notes

- [P] = different files, no incomplete-task dependencies
- [Story] labels map to US1–US4 from spec.md
- Canonical terms: **designated owner**, **shared-list mutate**, **proxy create**, API field `ownerUserId`
- No dedicated notification work (FR-015)
- Income proxy explicitly out of scope — tests must assert denial
- Commit after each task or logical group
- Stop at checkpoints to validate independently
