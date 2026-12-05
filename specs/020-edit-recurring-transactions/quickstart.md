# Quickstart: Edit Posted Recurring Transactions

## Prerequisites

- `pnpm install`
- `DATABASE_URL` for integration tests (same as the recurring settings suite)

## Automated checks

```bash
pnpm exec vitest run \
  tests/integration/edit-recurring-transaction.test.ts \
  tests/unit/edit-recurring-transaction-ui.test.ts \
  tests/contract/openapi-smoke.test.ts
```

Expected after implementation (see [plan.md](./plan.md), [data-model.md](./data-model.md), and [contracts/openapi.yaml](./contracts/openapi.yaml)):

- A posted recurring expense patched from `"100"` to `"80"` with a new title shows those values on the transaction. The recurring rule and a previously posted month keep their previous amount and title. That month’s personal expense total is lower by exactly `"20"`.
- `fromRecurring` is true on that posting and false on a hand-entered expense.
- After the edit, the next due run does not change the corrected amount and does not add a second posting for that scheduled month.
- Moving a personal posting’s date from March into April leaves the occurrence month as March. March’s expense total no longer includes it. April’s total includes it once. A later due run can still post April’s own occurrence and does not post March again.
- Moving a household posting from a settled March into a settled April marks both settlements stale. A same-month household amount edit marks that month stale. A personal edit does not. The split on the household posting stays as it was when the save omits it.
- A posted recurring income can change category, account, description, and date, and its kind stays income.
- Amount `"0"`, a blank title, an archived account, an archived category, and a non-member’s patch leave the row unchanged.
- A paused or deleted rule still allows the posted transaction to be patched.
- A posted recurring transfer of `"50"` patched to `"30"` leaves the source balance `"20"` higher and the destination balance `"20"` lower than before the patch. Income and expense totals for the month stay the same. Changing the destination moves the full amount to the new account.
- Same source and destination, a cross-currency account, and another user’s account are rejected and both balances stay as they were.
- A hand-entered transfer patch is still a conflict and its balances stay as they were.
- A user who is not the transfer owner is forbidden and the row is unchanged.
- `edit-recurring-transaction-ui.test.ts` finds the notice sentence and the recurring-transfer Edit condition in the dialog source.
- Contract smoke lists `fromRecurring` and `transferToAccountId` in [contracts/openapi.yaml](./contracts/openapi.yaml).

## Manual UI smoke

- [ ] Post a recurring expense, open it from the personal transaction list, and read “This save changes only this transaction. The recurring rule and other months stay the same.” Change the amount and save. The list shows the new amount. The recurring rule still shows the old amount.
- [ ] Open a hand-entered expense. That sentence is absent. Save still works.
- [ ] Post a recurring transfer. Edit is available. Change the amount and the destination account. Both account balances follow the new transfer. A hand-entered transfer still has no Edit action.
- [ ] On the household dashboard, open a posted recurring household expense. The same sentence is visible. Save, and the household totals match the new amount.
