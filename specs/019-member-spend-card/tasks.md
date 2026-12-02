---
description: "Task list for Spend by Member"
---

# Tasks: Spend by Member

**Input**: Design documents from `/specs/019-member-spend-card/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Mandatory for authz and monetary calculation (Tracker constitution). Included in both stories.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Fullstack Next.js at repo root per plan.md: `app/`, `src/`, `tests/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Wire the 019 contract into existing OpenAPI smoke (no schema migration, no new packages)

- [X] T001 [P] Extend contract smoke in `tests/contract/openapi-smoke.test.ts` with `CRITICAL_019` against `specs/019-member-spend-card/contracts/openapi.yaml` (`/households/{householdId}/dashboard/spend-by-member`, `yearMonth`, `totalMinor`, `amountMinor`, `label`)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: One expense filter that is the expense half of the household month ledger, so the card cannot drift from the household expense total

**⚠️ CRITICAL**: No user story work begins until this phase is complete

- [X] T002 Add `householdMonthExpenseWhere(householdId, start, end)` in `src/server/services/household-cashflow-service.ts`. It returns `householdMonthLedgerWhere(householdId, start, end)` with `type` overridden to `"expense"`. Do not call it from `getHouseholdCashflowOverview`, `getHouseholdTrends`, or `getHouseholdCategoryTrends`. Those totals must stay as they are.

**Checkpoint**: Expense filter exists and is unused; user stories can proceed

---

## Phase 3: User Story 1 - See How Much Each Person Spent (Priority: P1) 🎯 MVP

**Goal**: An active member sees a Spent by member card for the selected month, with each current member’s exact household-expense total, the person the spending belongs to (not the recorder), and the larger total first

**Independent Test**: With two members and known household expenses in one month, open the household view as either member and read each person’s total from the Spent by member card without using the transaction list.

### Tests for User Story 1 (MANDATORY — authz + money) ⚠️

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation.**
> Money assertions MUST be exact. Authz tests MUST prove denied cross-user access.

- [X] T003 [P] [US1] Failing composition test in `tests/unit/dashboard-layout.test.ts`: `src/components/HouseholdDashboardView.tsx` orders `CashflowSankey`, `IncomeExpenseBars`, `CategoryExpenseBars`, then `SpendByMemberCard`, then `WhoOwesWhomPanel`, then `<TransactionList`. The file still does not contain `AccountBalanceList`. It contains the loading copy `Loading spending…`. `src/components/SpendByMemberCard.tsx` contains `Spent by member`, `Total`, and `formatMoneyDisplay`, and does not contain `MonthSwitcher`. Replace the current assertion that `CategoryExpenseBars` is directly before `WhoOwesWhomPanel`.

- [X] T004 [P] [US1] Failing integration tests in `tests/integration/household-spend-by-member.test.ts` (skip without `DATABASE_URL`, same helpers as `tests/integration/household-transaction-list.test.ts`). Call `getHouseholdSpendByMember` from `src/server/services/household-cashflow-service.ts`. Return shape the tests assert: `{ yearMonth, currency, totalMinor: bigint, members: { userId, label, amountMinor: bigint }[] }`. Household A, members Ada and Bea, month `2026-12`, currency `EUR`. Ada household expense `amountMinor` `"100"` and no expense for Bea: both callers get the same `members` and `totalMinor` `100n`; Ada’s line is `100n` and Bea’s is `0n`; `label` is each user’s display name (`Test ${suffix}` from `createTestUser`). A household income of `"250"` does not change `totalMinor`. A voided household expense is absent. Ada `createTransaction` with `ownerUserId` Bea and this `householdId` for `"40"`: that `40n` is on Bea and not on Ada (FR-004). Set display names so Bea’s amount is `200n` and Ada’s is `100n`: Bea’s line is first. Set both display names to `Alex` with equal `100n` amounts: order follows email `localeCompare`, then `userId`. After `settleHouseholdMonth` and `removeHouseholdMember` of Bea, Bea’s December household expense is still on Ada’s card and `getHouseholdSpendByMember` for Bea rejects with `{ code: "forbidden" }`. A user who never joined is forbidden. A pending invitee is forbidden and is not a line on Ada’s card (SR-001, SR-002, FR-006, FR-009, FR-016).

### Implementation for User Story 1

- [X] T005 [US1] Add `getHouseholdSpendByMember(userId, householdId, yearMonth)` in `src/server/services/household-cashflow-service.ts`. Parse `yearMonth` with `YearMonthSchema` and throw `ServiceError("validation_error", "yearMonth must be YYYY-MM")` when it fails. Call `getHouseholdForMember`. Load non-voided expenses with `householdMonthExpenseWhere` from T002, selecting `userId` and `amountMinor` only (no `take`). Sum with `bigint` keyed by `userId`. Load active `HouseholdMembership` rows (`status: "active"`) with `user` `id`, `displayName`, and `email`. Every active member is a line, using `0n` when they have no expenses. Add a user who is not active only when their sum is not `0n`, loading that user the same way. `label` is `householdMemberLabel` from `src/server/services/household-service.ts`. `totalMinor` is the sum of the line amounts. Sort by `amountMinor` descending, then `label` via `localeCompare`, then raw email (empty string when missing), then `userId`. Do not read `createdByUserId`, `splitOverride`, or settlement rows. Do not use `Number` or float math.

- [X] T006 [US1] Add `GET` in `app/api/v1/households/[householdId]/dashboard/spend-by-member/route.ts`: `requireHouseholdMember`, required `yearMonth` via `YearMonthSchema` (missing or invalid → `ServiceError` `validation_error`), call `getHouseholdSpendByMember`, return `yearMonth`, `currency`, `totalMinor`, and `members` with `amountMinor` and `totalMinor` passed through `moneyToString`, per `specs/019-member-spend-card/contracts/openapi.yaml`.

- [X] T007 [US1] Make T004 pass against `getHouseholdSpendByMember` in `src/server/services/household-cashflow-service.ts`

- [X] T008 [P] [US1] Add `SpendByMemberCard` in `src/components/SpendByMemberCard.tsx` per `specs/019-member-spend-card/contracts/spend-by-member-ui.md`. Props are `currency`, `totalMinor` (decimal string), and `members` (`label`, `amountMinor` decimal string, `userId` only as a React key). Heading `Spent by member`. Render `members` in the given order; do not sort. Each row is `label` and `formatMoneyDisplay(amountMinor, currency)`. A final row labeled `Total` uses `formatMoneyDisplay(totalMinor, currency)`. Same bordered surface as `src/components/WhoOwesWhomPanel.tsx`, with no settlement badge and no `MonthSwitcher`. Do not render account names, expense titles, or `userId` as visible text.

- [X] T009 [US1] In `src/components/HouseholdDashboardView.tsx`, fetch `/api/v1/households/${householdId}/dashboard/spend-by-member?yearMonth=` inside the existing `Promise.all` and render `SpendByMemberCard` after `CategoryExpenseBars` and before `WhoOwesWhomPanel`. Store the payload in `spendByMember` via `useState` starting at `null`, and call `setSpendByMember` only after the fetch resolves. While `spendByMember` is `null`, show `Loading spending…` and do not render the card with an empty `members` array. Do not add a month control. Do not yet clear that state at the start of the effect (User Story 2 does that).

- [X] T010 [US1] Make T003 pass in `tests/unit/dashboard-layout.test.ts`

**Checkpoint**: US1 demoable — both members see who spent how much; a non-member is denied

---

## Phase 4: User Story 2 - Count Only This Household's Spending for This Month (Priority: P1)

**Goal**: The card counts only this household’s expenses for the selected month, credits the full amount to the person it belongs to, matches the household expense total, and drops the previous household or month

**Independent Test**: Seed one month with a household expense, a personal-only expense, a household income, a transfer, a settlement payment, and an expense tagged to a second household. Confirm the card equals that household’s expense total and ignores the rest. Repeat with an evenly split household expense and confirm the owner is credited the full amount.

### Tests for User Story 2 (MANDATORY — authz + money) ⚠️

- [X] T011 [US2] Add cases to `tests/integration/household-spend-by-member.test.ts` (same file as T004, so not [P]): a personal-only expense (`householdId` omitted) does not change the card; an expense tagged to a second household is absent from the first household’s card; `createAccount` + `createTransfer` in `src/server/services/transfer-service.ts` does not change it; a household expense in `2026-11` is absent from `2026-12`; a month with no household expenses lists every current member at `0n` and `totalMinor` `0n` and nobody else. An expense of `100n` under the default equal split still contributes `100n` to its owner and `0n` to the other member, while `getWhoOwesWhom` in `src/server/services/who-owes-service.ts` still has one obligation of `50n` from the non-owner to the owner (CR-003). `moneyToString(totalMinor)` equals `getHouseholdCashflowOverview(...).expenseTotalMinor` (CR-002). After `settleHouseholdMonth`, settlement rows do not change `totalMinor`. `updateTransaction` of the household expense to a new exact amount updates that person’s line and `totalMinor` to the new cashflow expense total. A current member with no expenses who is then settled and removed is absent afterward; a former member whose included sum is `0n` is absent (FR-008, FR-011–FR-015, FR-018–FR-020). Calling `getHouseholdSpendByMember` does not change a `getWhoOwesWhom` snapshot taken before the call.

- [X] T012 [P] [US2] Failing source assertion in `tests/unit/dashboard-layout.test.ts`: inside the `useEffect` in `src/components/HouseholdDashboardView.tsx` that depends on `householdId` and `yearMonth`, `setSpendByMember(null)` (the state setter used for this card) appears before the `await` of the dashboard fetch. The integration file does not cover this client clear.

### Implementation for User Story 2

- [X] T013 [US2] In `src/components/HouseholdDashboardView.tsx`, call the spend-by-member state setter with `null` as the first line of that effect, next to `setTransactions(null)`, before the request resolves, so the prior household or month does not stay on screen. Do not add a second month control. Leave the existing `reloadToken` path so a transaction-list save or void refetches this card with the other panels.

- [X] T014 [US2] Make T011 pass in `tests/integration/household-spend-by-member.test.ts` and T012 pass in `tests/unit/dashboard-layout.test.ts`. If T005’s filter already excludes those rows, do not widen it and do not change `src/server/services/who-owes-service.ts` or `src/server/domain/settlement.ts`. Fix `getHouseholdSpendByMember` in `src/server/services/household-cashflow-service.ts` only if a case fails.

**Checkpoint**: US2 demoable — the card matches the household expense total; splits, personal rows, and other households stay out

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Filter guard and quickstart

- [X] T015 [P] Confirm `getHouseholdSpendByMember` in `src/server/services/household-cashflow-service.ts` uses `householdMonthExpenseWhere`, selects no account fields, and does not call `Number` or `parseFloat`. Confirm `getHouseholdCashflowOverview` still uses `householdMonthLedgerWhere` unchanged.

- [X] T016 Run the automated checks in `specs/019-member-spend-card/quickstart.md`: `tests/unit/dashboard-layout.test.ts`, `tests/integration/household-spend-by-member.test.ts`, `tests/contract/openapi-smoke.test.ts`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS all user stories
- **User Stories (Phase 3–4)**: Both depend on Foundational. US2 edits the integration file and the dashboard view that US1 introduces, so implement US1 → US2
- **Polish (Phase 5)**: Depends on the desired stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: After Foundational — spend service, route, card, and household dashboard section
- **User Story 2 (P1)**: After US1 — extra cases in the same integration file, plus clearing stale card state in `HouseholdDashboardView.tsx` (T012 asserts the clear; T013 implements it)

### Within Each User Story

- Tests MUST be written and FAIL before implementation
- Expense filter before `getHouseholdSpendByMember`
- Service before the route
- Card component before dashboard wiring
- Story complete before moving to the next

### Parallel Opportunities

- T003 // T004 (layout file vs integration file)
- T008 // T005 (card component vs service) after T002
- T011 // T012 (integration file vs layout file) after US1’s edits to the integration file
- T015 can run beside the quickstart command once the stories are done

---

## Parallel Example: User Story 1

```bash
# After T002, write both failing tests together:
Task: "Layout order in tests/unit/dashboard-layout.test.ts"
Task: "Integration tests in tests/integration/household-spend-by-member.test.ts"

# Then service and card together:
Task: "getHouseholdSpendByMember in src/server/services/household-cashflow-service.ts"
Task: "SpendByMemberCard in src/components/SpendByMemberCard.tsx"

# Then sequential:
Task: "GET app/api/v1/households/[householdId]/dashboard/spend-by-member/route.ts"
Task: "Wire HouseholdDashboardView.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Both members see who spent how much for the month; a non-member is denied
5. Demo the card. User Story 2 then proves the exclusions, the split, the expense-total match, and the stale-card clear.

### Incremental Delivery

1. Setup + Foundational → expense half of the shared month filter
2. US1 → Spent by member card on the household dashboard (MVP)
3. US2 → personal, income, transfer, settlement, and other-household amounts proven absent; full expense amount stays on the owner; month and household switches drop stale amounts
4. Polish → filter guard + quickstart

### Parallel Team Strategy

Prefer one implementer through US1 → US2 because both touch `HouseholdDashboardView.tsx` and `tests/integration/household-spend-by-member.test.ts`. After T002, the integration test file (T004) and the card component (T008) can be written in parallel.

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story
- No Prisma migration; no new packages; do not change split or settlement calculation
- Verify tests fail before implementing
- Suggested MVP: User Story 1. The expense filter from T002 and T005 already limits lines to this household’s expenses and credits `Transaction.userId`. User Story 2 proves personal-only, other-household, income, transfer, and settlement amounts stay off the card, that a split does not divide the line, and that a month or household change drops the previous amounts.
