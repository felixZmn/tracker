# Data Model: Edit Posted Recurring Transactions

No new models and no migration. Money stays integer minor units on `Transaction.amountMinor`.

## Transaction (existing, updated in place)

The posted income, expense, or transfer the user saves.

| Field | On this save |
| --- | --- |
| title | Replace when sent. Required non-empty after sanitize (max 200). |
| description | Replace when sent. Null clears it. Whitespace-only becomes null (max 2000). |
| amountMinor | Replace when sent. Integer minor units, greater than zero. |
| accountId | Replace when sent. Active account owned by `userId`, same `currency` as the posting. For a transfer this is the source account. |
| transferToAccountId | Transfer only, when sent. Active account owned by `userId`, same currency, different from `accountId`. Unchanged on income and expense. |
| categoryId | Income and expense only, under the existing category rules. Stays null on a transfer. |
| effectiveAt | Replace when sent. Reports follow this date. |
| householdId | Income and expense only, under the existing household rules. Stays null on a transfer. |
| splitOverride | Unchanged unless a caller sends it on an income or expense, using the existing share rules. The edit dialog does not send it. Rejected on a transfer. |
| type | Unchanged. |
| currency | Unchanged. |
| userId | Unchanged. The person the posting belongs to stays the same. |
| voidedAt | A row with `voidedAt` set is not editable. Transfer void still uses the existing delete path. |
| updatedByUserId | Set to the actor. |

Household settlement behavior is the existing `updateTransaction` behavior: an active settlement for an affected household month becomes `stale`. A personal posting does not mark a settlement stale. A transfer has no household, so it does not mark one stale.

## RecurringOccurrence (existing, not rewritten)

Links one rule to one posted transaction for one scheduled month.

| Field | On this save |
| --- | --- |
| definitionId | Unchanged. |
| yearMonth | Unchanged, including when `effectiveAt` moves to another calendar month. |
| transactionId | Unchanged. Still points at the edited row. |
| generatedAt | Unchanged. |

Unique `(definitionId, yearMonth)` stays. The next automatic posting finds this row and does not create another transaction for that scheduled month.

A removed income or expense still drops this row through the existing relation. This feature does not change that.

## RecurringDefinition (existing, not written)

Title, description, amount, accounts, category, day, household, owner, active flag, and `deletedAt` stay as they were. A paused (`active` false) or soft-deleted rule does not block editing a transaction it already posted.

## fromRecurring (response field, not stored)

`true` when a `RecurringOccurrence` row exists for the transaction. `false` otherwise. Not a column.

## Validation

- Amount greater than zero, exact minor units, posting currency.
- Title present.
- Account and category, when changed, are active and belong to the posting owner. Category kind matches income or expense.
- Transfer source and destination differ, share the posting currency, and belong to the posting owner.
- Kind, currency, and owner cannot be changed because the patch body has no such fields, and the service does not assign them.
- Hand-entered transfer and any settlement: conflict, row unchanged.
- Actor who fails the existing shared-list mutate check: forbidden, row unchanged. A personal transfer’s owner is the only actor who passes that check.

## State

```text
posted (voidedAt null, occurrence present or absent)
  -- authorized edit --> posted (same id, occurrence yearMonth unchanged)
  -- invalid or forbidden edit --> posted (no change)
  -- already voided or missing --> not editable
```
