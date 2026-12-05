---
description: "Task list for Edit Posted Recurring Transactions"
---

# Tasks: Edit Posted Recurring Transactions

**Input**: Design documents from `/specs/020-edit-recurring-transactions/`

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

**Purpose**: Wire the 020 contract into existing OpenAPI smoke (no schema migration, no new packages)

- [X] T001 [P] Extend contract smoke in `tests/contract/openapi-smoke.test.ts` with `CRITICAL_020` against `specs/020-edit-recurring-transactions/contracts/openapi.yaml`. The file must contain the strings `fromRecurring` and `transferToAccountId`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Tell every existing transaction read whether the row was posted by a recurring rule, and accept a transfer destination on the existing patch body

**⚠️ CRITICAL**: No user story work begins until this phase is complete

- [X] T002 [P] In `src/server/api/serialize.ts`, extend `serializeTransaction` so its transaction argument may include `recurringOccurrence?: { id: string } | null`. Add `fromRecurring: boolean` to the returned object. It is true only when `recurringOccurrence` is a non-null object. Do not add `definitionId` or any other occurrence field. Leave every existing field as it is.

- [X] T003 [P] Include `recurringOccurrence: { select: { id: true } }` on the `findMany` in `listTransactions` and the `findFirst` in `getTransactionForActor` in `src/server/services/transaction-service.ts`, and on the `findMany` in `listHouseholdTransactions` in `src/server/services/household-cashflow-service.ts`. Do not change their where clauses, order, or authz.

- [X] T004 [P] Add `fromRecurring: boolean` to `ApiTransaction` in `src/lib/api-client.ts`.

- [X] T005 [P] Add optional `transferToAccountId: z.string().min(1)` to `TransactionPatchBodySchema` in `src/lib/schemas.ts`. Do not add `type`, `currency`, or `userId` to that schema.

**Checkpoint**: Reads can carry `fromRecurring`; the patch body can name a destination account. User stories can proceed.

---

## Phase 3: User Story 1 - Correct One Posted Recurring Income or Expense (Priority: P1) 🎯 MVP

**Goal**: An authorized user changes one posted recurring income or expense. The list and that month’s totals show the new values. The rule, the occurrence month, and every other posted month stay as they were. The edit dialog says the save applies only to this transaction.

**Independent Test**: Post one recurring expense, change its amount from 100 to 80 and its title, and confirm the list and that month’s expense total show the new values while the rule and any other posted month still show the old values.

### Tests for User Story 1 (MANDATORY — authz + money) ⚠️

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation.**
> Money assertions MUST be exact. Authz tests MUST prove denied cross-user access.

- [X] T006 [P] [US1] Failing integration tests in `tests/integration/edit-recurring-transaction.test.ts` (skip without `DATABASE_URL`, same `createTestUser` / `cleanupUser` as `tests/integration/helpers.ts`, and the same `createRecurringDefinition`, `deleteRecurringDefinition`, `runAllDueRecurring`, and `makeDue` pattern as `tests/integration/recurring-settings.test.ts`). Call `updateTransaction` and `listTransactions` from `src/server/services/transaction-service.ts`, `serializeTransaction` from `src/server/api/serialize.ts`, `getCashflowOverview` from `src/server/services/cashflow-service.ts`, and `listHouseholdTransactions` from `src/server/services/household-cashflow-service.ts`. Use currency `EUR` and fixed UTC dates.

  Personal expense: create a recurring expense titled `Original` for amountMinor `"100"` and `makeDue` it for `2026-03-15`, then `runAllDueRecurring(new Date(Date.UTC(2026, 2, 15)))`. `serializeTransaction` on that `listTransactions` row has `fromRecurring: true`. A hand-entered `createTransaction` expense in the same month has `fromRecurring: false`. `updateTransaction` sets title `Corrected` and amountMinor `"80"`. The transaction row is `80n` / `Corrected`. `getCashflowOverview` for `2026-03` has `expenseTotalMinor` `"80"` (this is the only March expense). The recurring definition is still title `Original` and `amountMinor` `100n`. The occurrence `yearMonth` is still `"2026-03"`. `type`, `currency`, and `userId` are unchanged.

  Another month: also post `2026-04` from the same rule before the March edit, with the rule still at `"100"`. After the March edit, the April transaction is still `100n` and title `Original`.

  Income: create a second income category with `createCategory` from `src/server/services/category-service.ts` named `Bonus` and kind `income`, and a second account with `createAccount` named `Wallet`. Post a recurring income titled `Salary` for `"100"` on `2026-03-15` using the default salary category and Checking. `updateTransaction` sets `categoryId` to Bonus, `accountId` to Wallet, description `Note`, and `effectiveAt` to `2026-03-20T12:00:00.000Z`. The row shows those values, `type` stays `"income"`, and `getCashflowOverview` for `2026-03` has `incomeTotalMinor` `"100"`.

  Description `"   "` saves as `null`. Amount `"0"` and title `""` reject with `{ code: "validation_error" }` and leave `amountMinor` and `title` unchanged. Set the expense account `archivedAt` to now, patch `accountId` to it, expect `validation_error`, then clear `archivedAt`. The row’s `accountId` is unchanged. Set the expense category `archivedAt` to now, patch `categoryId` to it, expect `validation_error`, then clear `archivedAt`. The row’s `categoryId` is unchanged.

  Set the definition `active: false` and the patch still saves. Call `deleteRecurringDefinition` and a later patch still saves. Set `voidedAt` and `updateTransaction` rejects with `{ code: "not_found" }`.

  Household: two members as in `twoMemberHousehold` in `tests/integration/recurring-settings.test.ts`. Ada creates a household recurring expense for `"100"` on the household, posts `2026-03`, and `settleHouseholdMonth` from `src/server/services/settlement-service.ts`. Record `splitOverride` before the patch. Ada’s `updateTransaction` to `"80"` omits `splitOverride`, leaves `userId` as Ada, leaves `splitOverride` equal to the recorded value, and sets that March settlement `status` to `"stale"`. `listHouseholdTransactions` for Bea serializes `fromRecurring: true` on that row. Bea, an active co-member, may patch the title. A user who never joined gets `{ code: "forbidden" }` and the amount stays `80n`. A personal-only recurring expense edit does not create a settlement.

- [X] T007 [P] [US1] Failing source test in `tests/unit/edit-recurring-transaction-ui.test.ts`. Read `src/components/EditTransactionDialog.tsx`. It must contain the exact sentence `This save changes only this transaction. The recurring rule and other months stay the same.` and that sentence must be rendered only when `transaction.fromRecurring` is true. The file must not contain `SplitOverrideEditor`.

### Implementation for User Story 1

- [X] T008 [US1] In `updateTransaction` in `src/server/services/transaction-service.ts`, load `recurringOccurrence: { select: { id: true } }` with the existing row and return it on the updated row (`update` `include`, or a follow-up read). Do not write `RecurringDefinition` or `RecurringOccurrence`. Do not assign `type`, `currency`, or `userId`. Keep the existing income and expense field updates, `parseAmountMinor`, settlement staleness, and `assertCanSharedListMutate`. Keep rejecting a transfer with no occurrence and every settlement with the current conflict messages. Do not change `deleteTransaction`.

- [X] T009 [US1] In `src/components/EditTransactionDialog.tsx`, when `transaction.fromRecurring` is true, show the sentence from `specs/020-edit-recurring-transactions/contracts/edit-posted-recurring-ui.md` inside the dialog, above the fields. When it is false, do not show that sentence. Leave the income and expense fields, household checkbox, save body, and Delete action as they are. Do not add a split editor. Do not yet show Edit for transfers (User Story 2).

- [X] T010 [US1] Make T006 and T007 pass against `src/server/services/transaction-service.ts` and `src/components/EditTransactionDialog.tsx`.

**Checkpoint**: US1 demoable — one posted income or expense can be corrected, the rule and other months stay put, and a non-member is denied

---

## Phase 4: User Story 2 - Correct One Posted Recurring Transfer (Priority: P1)

**Goal**: The owner corrects one posted recurring transfer’s amount, accounts, title, description, and date. Both account balances follow the new transfer. Income and expense totals ignore it. A hand-entered transfer still cannot be edited.

**Independent Test**: Post a recurring transfer of 50 from Checking to Savings, change it to 30 into another account the owner holds, and confirm Checking is 20 higher than before the save, the old Savings account loses the 50, the new account gains 30, and income and expense totals stay the same.

### Tests for User Story 2 (MANDATORY — authz + money) ⚠️

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation.**

- [X] T011 [P] [US2] Extend `tests/integration/edit-recurring-transaction.test.ts`. Create a second account with `createAccount` from `src/server/services/account-service.ts` named `Savings`, and a third named `Buffer`, all `EUR`. Create a recurring transfer of `"50"` from Checking to Savings, `makeDue` for `2026-03-15`, and `runAllDueRecurring`. `serializeTransaction` has `fromRecurring: true`, `type` `"transfer"`, and `householdId` null.

  Record `getBalancesOverview` from `src/server/services/balance-service.ts` before the patch. `updateTransaction` sets amountMinor `"30"`. Checking `currentBalanceMinor` is `20n` higher than before the patch. Savings `currentBalanceMinor` is `20n` lower. `getCashflowOverview` for `2026-03` still has the same `incomeTotalMinor` and `expenseTotalMinor` as before the patch. The definition `amountMinor` is still `50n`. The occurrence `yearMonth` is still `"2026-03"`.

  Patch `transferToAccountId` to Buffer for the full `"30"`. Savings no longer includes that transfer (its balance matches the pre-transfer balance). Buffer’s balance is `30n` higher than before this destination change. Checking is unchanged by the destination change.

  Same `accountId` and `transferToAccountId` rejects with `{ code: "validation_error" }` and both balances stay as they were. An archived destination rejects with `validation_error`. A destination owned by another user rejects with `validation_error`. Create a `USD` account for the same owner with `prisma.account.create` (`currency: "USD"`, `openingBalanceMinor: 0n`, name `Dollar`). `createAccount` cannot do this because it copies the user’s `EUR`. Patching `transferToAccountId` to that Dollar account rejects with `{ code: "validation_error" }` and both EUR balances stay as they were. Sending `categoryId`, `householdId`, or `splitOverride` on the transfer rejects with `validation_error`. Sending `transferToAccountId` on a posted recurring expense created in this test rejects with `validation_error` and does not set `transferToAccountId`.

  A second user calling `updateTransaction` on the transfer gets `{ code: "forbidden" }` and the amount stays unchanged. A hand-entered transfer created through `createTransfer` in `src/server/services/transfer-service.ts` has `fromRecurring: false`. Patching it rejects with `{ code: "conflict", message: "Transfer transactions cannot be edited" }` and both balances stay as they were.

- [X] T012 [P] [US2] Extend `tests/unit/edit-recurring-transaction-ui.test.ts` so `src/components/EditTransactionDialog.tsx` shows Edit for a transfer only when `fromRecurring` is true, still hides Edit for `settlement`, and the transfer form sends `transferToAccountId` and does not render a category field when `type` is `transfer`.

### Implementation for User Story 2

- [X] T013 [US2] In `updateTransaction` in `src/server/services/transaction-service.ts`, when the row is a transfer and `recurringOccurrence` is present, allow title, description, amountMinor, accountId, transferToAccountId, and effectiveAt. Both accounts must be active, owned by `existing.userId`, and use `existing.currency`. They must differ. Use the conflict message `Transfer transactions cannot be edited` only when the transfer has no occurrence. Reject `categoryId`, `householdId`, and `splitOverride` on a transfer with `validation_error`. Reject `transferToAccountId` on an income or expense with `validation_error`. Do not set `householdId`, `categoryId`, `type`, `currency`, or `userId` on the transfer. Do not write the recurring rule or occurrence. Keep `assertCanSharedListMutate` before the write. Add `transferToAccountId` to `UpdateTransactionInput` in that file.

- [X] T014 [US2] In `src/components/EditTransactionDialog.tsx`, follow `specs/020-edit-recurring-transactions/contracts/edit-posted-recurring-ui.md`. Show Edit when `type` is `transfer` and `fromRecurring` is true. Keep Edit hidden for other transfers and for settlements. For a recurring transfer, show source account and destination account, hide category and the household checkbox, and send `transferToAccountId` without `categoryId`. Keep the US1 notice when `fromRecurring` is true.

- [X] T015 [US2] Make T011 and T012 pass against `src/server/services/transaction-service.ts` and `src/components/EditTransactionDialog.tsx`.

**Checkpoint**: A posted recurring transfer can be corrected; a hand-entered transfer and a non-owner cannot

---

## Phase 5: User Story 3 - Keep the Correction After the Next Automatic Posting (Priority: P2)

**Goal**: The next automatic posting leaves the corrected transaction as saved and does not add a second posting for the scheduled month, including after the user moves the date.

**Independent Test**: Correct a posted March recurring expense, run posting again for a later due month, and confirm March is still the corrected amount with one occurrence. Move that posting into April and confirm March is not posted again while April can still receive its own posting from the rule.

### Tests for User Story 3 (MANDATORY — money) ⚠️

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation.**

- [X] T016 [US3] Extend `tests/integration/edit-recurring-transaction.test.ts` with its own fixtures. Do not read rows created by the User Story 1 tests.

  Next posting: create a recurring expense titled `Original` for `"100"`, `makeDue` it for `2026-03-15`, and `runAllDueRecurring(new Date(Date.UTC(2026, 2, 15)))`. `updateTransaction` sets title `Corrected` and amountMinor `"80"`. Then `runAllDueRecurring(new Date(Date.UTC(2026, 3, 15)))` while the rule is still active and still `100n`. The March transaction id, `amountMinor` `80n`, and title `Corrected` are unchanged. Exactly one `RecurringOccurrence` exists for that definition and `yearMonth` `"2026-03"`. The April posting created by this run is `100n` and title `Original`.

  Personal date move: on a new user, post only March at `"100"`, then `updateTransaction` `effectiveAt` to `2026-04-10T12:00:00.000Z`. Occurrence `yearMonth` is still `"2026-03"` and `transactionId` is unchanged. `getCashflowOverview` `2026-03` `expenseTotalMinor` is `"0"`. `2026-04` `expenseTotalMinor` is `"100"`. Then `runAllDueRecurring(new Date(Date.UTC(2026, 3, 15)))`. There is still one occurrence for `"2026-03"`, linked to the moved transaction. There is one new occurrence for `"2026-04"` whose transaction amount is the rule’s `100n`, and April’s expense total is `"200"`. March’s expense total stays `"0"`.

  Household date move: on a new two-member household, post a household recurring expense for `"100"` in `2026-03`. Add a hand-entered household expense for `"40"` with `effectiveAt` `2026-04-05T12:00:00.000Z` so April has something to settle. `settleHouseholdMonth` for `2026-03` and for `2026-04`. Both settlements are `active`. `updateTransaction` on the March recurring posting sets `effectiveAt` to `2026-04-10T12:00:00.000Z`. The occurrence `yearMonth` is still `"2026-03"`. The March settlement and the April settlement are both `status` `"stale"`.

### Implementation for User Story 3

- [X] T017 [US3] In `updateTransaction` in `src/server/services/transaction-service.ts`, leave `RecurringOccurrence.yearMonth`, `definitionId`, and `transactionId` unchanged when `effectiveAt` changes. Do not call `runAllDueRecurring` or `processDueMonthsForDefinition` from the update. Make T016 pass without editing `src/server/services/recurring-service.ts`.

**Checkpoint**: A correction survives the next due run, and moving the date does not free the original month for a second posting

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Lock the serializer flag and run the quickstart

- [X] T018 [P] Extend `tests/unit/serialize-attribution.test.ts` so `serializeTransaction` sets `fromRecurring` true when `recurringOccurrence` is `{ id: "occ" }` and false when the field is omitted or null. No definition id appears in the JSON.

- [X] T019 Run the quickstart commands in `specs/020-edit-recurring-transactions/quickstart.md` (`tests/integration/edit-recurring-transaction.test.ts`, `tests/unit/edit-recurring-transaction-ui.test.ts`, `tests/contract/openapi-smoke.test.ts`) and fix any failure in the files those tests cover.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS all user stories
- **User Story 1 (Phase 3)**: Depends on Foundational — no dependency on US2 or US3
- **User Story 2 (Phase 4)**: Depends on Foundational and on US1, because both edit `updateTransaction` in `src/server/services/transaction-service.ts` and the same integration test file
- **User Story 3 (Phase 5)**: Depends on US1 — the correction it re-checks is the US1 expense edit
- **Polish (Phase 6)**: Depends on the stories being present

### User Story Dependencies

- **User Story 1 (P1)**: Starts after Foundational. MVP.
- **User Story 2 (P1)**: Starts after US1 lands in `transaction-service.ts` and the integration test file. Independently testable with a recurring transfer once that file is free.
- **User Story 3 (P2)**: Starts after US1. Does not require the transfer editor.

### Within Each User Story

- Tests MUST be written and FAIL before implementation
- Service behavior before the dialog that calls it
- Story complete before the next story that edits the same file

### Parallel Opportunities

- T001 can run beside nothing else in Setup; T002, T003, T004, and T005 are different files and run together after Setup
- T006 and T007 can run together
- T011 and T012 can run together
- T018 can run beside T019 only after the stories it locks are implemented; T018 does not touch the files T019’s failures are expected to fix except `src/server/api/serialize.ts`

---

## Parallel Example: User Story 1

```bash
# Tests together, before implementation:
Task: "Integration tests in tests/integration/edit-recurring-transaction.test.ts"
Task: "Source test in tests/unit/edit-recurring-transaction-ui.test.ts"

# Then sequential:
Task: "updateTransaction include in src/server/services/transaction-service.ts"
Task: "Notice in src/components/EditTransactionDialog.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: A posted recurring expense changes from 100 to 80, the rule stays 100, and a non-member is denied
5. Demo the personal and household edit dialogs with the one-posting sentence

### Incremental Delivery

1. Setup + Foundational → `fromRecurring` on existing reads, destination account allowed on the patch body
2. US1 → correct a posted income or expense (MVP)
3. US2 → correct a posted recurring transfer; hand-entered transfers stay conflicts
4. US3 → the next due run keeps the correction and does not repost that scheduled month
5. Polish → serializer unit check and quickstart

### Parallel Team Strategy

Prefer one implementer through US1 → US2 because both write `src/server/services/transaction-service.ts` and `tests/integration/edit-recurring-transaction.test.ts`. After T005, T006 and T007 can be written together. US3 can start once US1’s expense edit is green, without waiting for US2.

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to a user story
- No Prisma migration; no new packages; do not change `deleteTransaction`, `voidTransfer`, or `recurring-service.ts` generation
- One save changes the posted transaction only. The rule and `RecurringOccurrence.yearMonth` stay unchanged
- Verify tests fail before implementing
- Amounts in tests are integer minor-unit strings or bigints, never floats
