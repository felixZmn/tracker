---
description: "Task list for Household Expense and Income List"
---

# Tasks: Household Expense and Income List

**Input**: Design documents from `/specs/018-household-expense-list/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Mandatory for authz and monetary calculation (Tracker constitution). Included in all three stories.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Fullstack Next.js at repo root per plan.md: `app/`, `src/`, `tests/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Wire the 018 contract into existing OpenAPI smoke (no schema migration, no new packages)

- [X] T001 [P] Extend contract smoke in `tests/contract/openapi-smoke.test.ts` with `CRITICAL_018` against `specs/018-household-expense-list/contracts/openapi.yaml` (`/households/{householdId}/dashboard/transactions`, `yearMonth`, `amountMinor`, `owner`)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: One month-ledger filter shared by household cashflow and the new list, so the two cannot drift

**⚠️ CRITICAL**: No user story work begins until this phase is complete

- [X] T002 Add `householdMonthLedgerWhere(householdId, start, end)` in `src/server/services/household-cashflow-service.ts` and use it inside `getHouseholdCashflowOverview` only. The where-clause is `householdId`, `voidedAt: null`, `type: { in: ["income", "expense"] }`, and `effectiveAt` inside `utcMonthRange`. Do not change `getHouseholdTrends` or `getHouseholdCategoryTrends`. Existing household cashflow totals must stay the same.

**Checkpoint**: Shared filter is in the cashflow overview; user stories can proceed

---

## Phase 3: User Story 1 - See This Household's Incomes and Expenses (Priority: P1) 🎯 MVP

**Goal**: An active member sees every household income and expense for the selected month, including other members' rows, with title, kind, date, exact amount, and owner

**Independent Test**: With two members and known household incomes and expenses in one month, open the household dashboard as either member and confirm every matching row is listed with the correct member, kind, date, and amount.

### Tests for User Story 1 (MANDATORY — authz + money) ⚠️

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation.**
> Money assertions MUST be exact. Authz tests MUST prove denied cross-user access.

- [X] T003 [P] [US1] Failing composition test in `tests/unit/dashboard-layout.test.ts`: `src/components/HouseholdDashboardView.tsx` still orders `CashflowSankey`, `IncomeExpenseBars`, `CategoryExpenseBars`, then `WhoOwesWhomPanel`, and `WhoOwesWhomPanel` comes before `TransactionList`. The file still does not contain `AccountBalanceList`. Replace the current assertion that the view does not contain `TransactionList`.
- [X] T004 [P] [US1] Failing integration tests in `tests/integration/household-transaction-list.test.ts` (skip without `DATABASE_URL`, same helpers as `tests/integration/household-category-trends.test.ts`): household A, members Ada and Bea. Ada household expense `amountMinor` `"100"` and Bea household income `"250"` in `2026-09` both appear from `listHouseholdTransactions` for Ada and for Bea. Owner `displayName` or email is loaded on each row. `amountMinor` values are exact bigints `100n` and `250n` (CR-001). A later `effectiveAt` sorts before an earlier one; two rows with the same `effectiveAt` sort by later `createdAt` first (create the later-dated row first). A voided household expense is absent. After `settleHouseholdMonth` and `removeHouseholdMember` of Bea, Bea's September household row is still returned for Ada, and `listHouseholdTransactions` for Bea is denied. A user who never joined is denied (SR-001, SR-002). Ada's and Bea's id lists are equal before Bea leaves (FR-003). Ada `createTransaction` with `ownerUserId` set to Bea and this `householdId`: that expense's `userId` is Bea and `createdByUserId` is Ada (FR-005).

### Implementation for User Story 1

- [X] T005 [US1] Add `listHouseholdTransactions(userId, householdId, yearMonth)` in `src/server/services/household-cashflow-service.ts`: `getHouseholdForMember`, then `findMany` with `householdMonthLedgerWhere` from T002, `include` `user`, `createdBy`, and `updatedBy` (id, displayName, email), `orderBy` `effectiveAt` desc then `createdAt` desc, no `take` (FR-012)
- [X] T006 [US1] Add `GET` in `app/api/v1/households/[householdId]/dashboard/transactions/route.ts`: `requireHouseholdMember`, required `yearMonth` via `YearMonthSchema`, call `listHouseholdTransactions`, return `{ yearMonth, items }` using `serializeTransaction` with `owner`, `recordedBy`, and `lastUpdatedBy` per `specs/018-household-expense-list/contracts/openapi.yaml`
- [X] T007 [US1] Make T004 pass against `listHouseholdTransactions` in `src/server/services/household-cashflow-service.ts`
- [X] T008 [P] [US1] Add household presentation to `TransactionList` in `src/components/EditTransactionDialog.tsx`: optional `variant` `"personal" | "household"` (default `"personal"`) and `viewerUserId`. Household variant omits the Shared badge. Show “Recorded for you” only when `createdViaProxy` is true and `tx.userId === viewerUserId`. Keep owner, “recorded by”, and “updated by” lines. Leave the personal dashboard call in `app/(app)/dashboard/page.tsx` on the default variant.
- [X] T009 [US1] In `src/components/HouseholdDashboardView.tsx`, fetch `/api/v1/households/${householdId}/dashboard/transactions?yearMonth=` in the existing `Promise.all` and render `TransactionList` with `variant="household"` after `WhoOwesWhomPanel`, under a “Transactions” heading. Store the payload in `transactions` via `useState` starting at `null`, and call `setTransactions` only after the fetch resolves. While `transactions` is `null`, show a loading line and do not pass `[]` (that would flash the empty state). Pass `viewerUserId` from `app/(app)/households/[householdId]/dashboard/page.tsx` (`requireUser` id) into `HouseholdDashboardView`.
- [X] T010 [US1] Make T003 pass in `tests/unit/dashboard-layout.test.ts`

**Checkpoint**: US1 demoable — both members see the month’s household incomes and expenses; a non-member is denied

---

## Phase 4: User Story 2 - Keep the List Inside This Household and Month (Priority: P1)

**Goal**: The list follows the dashboard month and household, and omits personal-only rows, other households, transfers, and settlement entries

**Independent Test**: Seed one month with a household expense, a personal-only expense, a transfer, a settlement entry, and an expense tagged to a second household. Open the first household and confirm only its income and expense rows appear. Change the month and switch households and confirm the rows follow.

### Tests for User Story 2 (MANDATORY — authz + money) ⚠️

- [X] T011 [US2] Add failing cases to `tests/integration/household-transaction-list.test.ts` (same file as T004, so not [P]): a personal-only expense (`householdId` omitted) is absent; an expense tagged to a second household is absent from the first household’s list; `createAccount` + `createTransfer` in `src/server/services/transfer-service.ts` does not appear; after `settleHouseholdMonth`, settlement rows are absent and the pre-settlement household expense remains; an expense in `2026-08` is absent from a `2026-09` list; a month with no household incomes or expenses returns `[]`. Sum of income `amountMinor` equals `getHouseholdCashflowOverview(...).incomeTotalMinor`, and the expense sum equals `expenseTotalMinor`, as exact integer strings (CR-002).

- [X] T012 [P] [US2] Failing source assertion in `tests/unit/dashboard-layout.test.ts`: inside the `useEffect` in `src/components/HouseholdDashboardView.tsx` that depends on `householdId` and `yearMonth`, `setTransactions(null)` appears before the `await` of the dashboard fetch. A fresh query in `tests/integration/household-transaction-list.test.ts` does not cover this client clear.

### Implementation for User Story 2

- [X] T013 [US2] In `src/components/HouseholdDashboardView.tsx`, call `setTransactions(null)` as the first line of that effect, before the request resolves, so the prior household or month does not stay on screen. Empty `items` after a successful load still uses the existing “No transactions this month yet.” copy in `src/components/EditTransactionDialog.tsx`. Do not add a second month control.
- [X] T014 [US2] Make T011 pass in `tests/integration/household-transaction-list.test.ts` and T012 pass in `tests/unit/dashboard-layout.test.ts`. If T005’s filter already excludes those rows, do not widen it; fix the filter in `src/server/services/household-cashflow-service.ts` only if a case fails.

**Checkpoint**: US2 demoable — scope matches the household cashflow month; personal and other-household rows stay off the list

---

## Phase 5: User Story 3 - Change a Listed Row Only When Already Allowed (Priority: P2)

**Goal**: Edit or void from the household list uses today’s shared-list permission. A successful change refreshes the list and the household totals together. A denied change leaves the row as it was.

**Independent Test**: As a member who may already edit a household expense, change it and confirm the updated row and cashflow total. As a member who may not change a listed row, confirm the row stays visible and the stored amount is unchanged.

### Tests for User Story 3 (MANDATORY — authz + money) ⚠️

- [X] T015 [P] [US3] Add cases to `tests/integration/household-transaction-list.test.ts` (same file as T011, so run after T014; parallel with T016): while Ada and Bea are both active, Bea `updateTransaction` on Ada’s household expense to a new exact `amountMinor`; `listHouseholdTransactions` returns that amount and `getHouseholdCashflowOverview` `expenseTotalMinor` equals the new sum (CR-002, CR-003 read path does not itself write). Then `settleHouseholdMonth` and `removeHouseholdMember` of Ada; the row is still listed for Bea; Bea `updateTransaction` on that row is denied and `amountMinor` is unchanged. Do not change `src/server/services/household-proxy-authz.ts` to force a pass.
- [X] T016 [P] [US3] Extend `tests/unit/dashboard-layout.test.ts` so `src/components/HouseholdDashboardView.tsx` passes `onMutated` into `TransactionList`, and `src/components/EditTransactionDialog.tsx` references `onMutated` next to `router.refresh`

### Implementation for User Story 3

- [X] T017 [P] [US3] Add optional `onMutated` to `TransactionList` in `src/components/EditTransactionDialog.tsx`. After a successful save and after a successful void, call `onMutated` beside the existing `router.refresh()`. Personal dashboard callers omit it.
- [X] T018 [P] [US3] In `src/components/HouseholdDashboardView.tsx`, keep a reload counter in the existing fetch effect (with `householdId` and `yearMonth`). Pass `onMutated` that increments it so cashflow, trends, category trends, who-owes-whom, and the transaction list refetch together.
- [X] T019 [US3] Make T015 pass in `tests/integration/household-transaction-list.test.ts` and T016 pass in `tests/unit/dashboard-layout.test.ts`

**Checkpoint**: US3 demoable — allowed edits show the new exact amount on the list and the totals; denied edits do not write

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Contract smoke, query guard, quickstart

- [X] T020 [P] Confirm `listHouseholdTransactions` and `getHouseholdCashflowOverview` in `src/server/services/household-cashflow-service.ts` both use `householdMonthLedgerWhere`, and the list query has no `take` / `skip`
- [X] T021 Run the automated checks in `specs/018-household-expense-list/quickstart.md`: `tests/unit/dashboard-layout.test.ts`, `tests/integration/household-transaction-list.test.ts`, `tests/contract/openapi-smoke.test.ts`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS all user stories
- **User Stories (Phase 3–5)**: All depend on Foundational. US2 and US3 edit files US1 introduces, so implement US1 → US2 → US3
- **Polish (Phase 6)**: Depends on the desired stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: After Foundational — list service, route, and household dashboard section
- **User Story 2 (P1)**: After US1 — extra cases in the same integration file, plus clearing stale rows in `HouseholdDashboardView.tsx` (T012 asserts the clear; T013 implements it)
- **User Story 3 (P2)**: After US1 UI — `onMutated` on the list component US1 added. The service case (T015) can be written before the refetch UI (T017, T018)

### Within Each User Story

- Tests MUST be written and FAIL before implementation
- Shared filter before `listHouseholdTransactions`
- Service before the route
- List component variant before dashboard wiring
- Story complete before moving to the next

### Parallel Opportunities

- T003 // T004 (layout file vs integration file)
- T008 // T005 (list component vs service) after T002
- T011 // T012 (integration file vs layout file)
- T015 // T016 (integration file vs layout file) after US2’s edits to the integration file
- T017 // T018 (dialog vs dashboard view) once `onMutated` is the agreed prop name

---

## Parallel Example: User Story 1

```bash
# After T002, write both failing tests together:
Task: "Layout order in tests/unit/dashboard-layout.test.ts"
Task: "Integration tests in tests/integration/household-transaction-list.test.ts"

# Then service and list variant together:
Task: "listHouseholdTransactions in src/server/services/household-cashflow-service.ts"
Task: "Household variant of TransactionList in src/components/EditTransactionDialog.tsx"

# Then sequential:
Task: "GET app/api/v1/households/[householdId]/dashboard/transactions/route.ts"
Task: "Wire HouseholdDashboardView.tsx and the dashboard page"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Both members see the month’s household rows; a non-member is denied
5. Demo the list. User Story 2 then proves the scope exclusions and the stale-row clear.

### Incremental Delivery

1. Setup + Foundational → shared month filter
2. US1 → list on the household dashboard (MVP)
3. US2 → personal, transfer, settlement, and other-household rows proven absent; month and household switches drop stale rows
4. US3 → allowed edit refreshes list and totals; denied edit does not write
5. Polish → contract smoke + quickstart

### Parallel Team Strategy

Prefer one implementer through US1 → US2 because both touch `HouseholdDashboardView.tsx` and `tests/integration/household-transaction-list.test.ts`. After T002, the integration test file (T004) and the list variant (T008) can be written in parallel.

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story
- No Prisma migration; no new packages; do not change `src/server/services/household-proxy-authz.ts`
- Verify tests fail before implementing
- Suggested MVP: User Story 1. The shared month filter from T002 and T005 already limits rows to this household’s incomes and expenses. User Story 2 proves personal-only, other-household, transfer, and settlement rows stay off the list, and that a month or household change drops the previous rows.
