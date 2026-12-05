# Research: Edit Posted Recurring Transactions

## Decision: Edit the posted row through the existing transaction update

**Decision**: Keep `PATCH /api/v1/transactions/{id}` and `updateTransaction`. Do not add a route, a model, or a migration. Do not write `RecurringDefinition` or `RecurringOccurrence.yearMonth` during the save.

**Rationale**: A posted income or expense from a recurring rule is already a normal `Transaction`. `updateTransaction` already changes title, description, amount, account, category, date, household tag, and split, marks an affected household settlement stale, and leaves the occurrence row in place. Generation skips a month when `RecurringOccurrence` exists for `(definitionId, yearMonth)`, so a later `runAllDueRecurring` does not overwrite the row or post that month again. Moving `effectiveAt` into another month does not change `yearMonth`, so the original scheduled month stays “already posted” and the destination month can still receive its own posting.

**Alternatives considered**: A new “edit occurrence” endpoint that also patches the rule (rejected: clarification A says the rule stays unchanged). Updating `RecurringOccurrence.yearMonth` when the date moves (rejected: that would free the original month for a second automatic posting).

## Decision: Signal a recurring posting with `fromRecurring`

**Decision**: Lists, get-by-id, and the PATCH response include `fromRecurring: true` when the transaction has a `RecurringOccurrence`. Otherwise `false`. Do not return the definition id.

**Rationale**: The edit screen must say, before save, that the change applies only to this posting. The client cannot infer that from title or amount. A boolean is enough for the notice and for showing Edit on a recurring transfer. The definition id is not needed and would widen the payload beyond the posting the user already sees.

**Alternatives considered**: Inferring recurrence from title matching a rule (rejected: ambiguous and wrong after either side is edited). Omitting the flag and always showing the notice (rejected: hand-entered transactions would show a false claim).

## Decision: Recurring transfers become editable; hand-entered transfers do not

**Decision**: When `type` is `transfer` and a `RecurringOccurrence` exists, `updateTransaction` accepts title, description, amount, source account (`accountId`), destination account (`transferToAccountId`), and date. Validation matches transfer creation: the two accounts differ, both are active accounts owned by the transaction’s `userId`, and both use the transaction’s existing currency. Category, household, split, kind, currency, and owner stay unchanged. A transfer with no occurrence still returns conflict `Transfer transactions cannot be edited`. Settlement rows stay conflict.

**Rationale**: Posted recurring transfers are the gap. `updateTransaction` rejects every transfer today, and the list hides Edit for every transfer. Hand-entered transfers stay remove-only, which the spec leaves unchanged. Account balances are derived in `computeAccountBalance` from non-voided rows, so changing the transfer row changes both balances on the next read with no separate balance write. Recurring transfers are personal (`householdId` null, `createdViaProxy` false), so `assertCanSharedListMutate` already allows only the owner.

**Alternatives considered**: Making every transfer editable (rejected: out of scope). Void plus a new manual transfer (rejected: that drops the occurrence link and can let the scheduler post the month again). A second transfer-only route (rejected: the list already saves through the transaction PATCH).

## Decision: Reuse the current edit dialog, with one notice and a transfer field set

**Decision**: `EditTransactionDialog` shows this notice when `fromRecurring` is true: “This save changes only this transaction. The recurring rule and other months stay the same.” Income and expense fields stay as they are today, including the household tag checkbox. The dialog does not gain a split editor. A recurring transfer dialog shows title, description, amount, source account, destination account, and date, and does not show category or household. The list shows Edit for income, expense, and a transfer with `fromRecurring`. It still hides Edit for settlements and for transfers with `fromRecurring` false.

**Rationale**: FR-003 matches what a hand-entered edit can already change. The current dialog does not edit split; the PATCH leaves `splitOverride` untouched when the field is omitted. Adding a split editor would be a new household feature. The notice is the FR-005 statement and is visible when the dialog opens, before save.

**Alternatives considered**: A separate recurring-transfer dialog component (rejected: one dialog already owns edit and delete). Editing the rule from this dialog (rejected: clarification A).

## Decision: Leave remove behavior as it is

**Decision**: `deleteTransaction` and `voidTransfer` stay unchanged. Deleting an income or expense still removes the row and, by the existing occurrence cascade, can clear the “already posted” link. Voiding a transfer still sets `voidedAt` and keeps the row.

**Rationale**: The spec says removal is unchanged. This feature only guarantees that an edit is not undone by the next automatic posting.

**Alternatives considered**: Blocking regeneration after delete (rejected: not this feature).
