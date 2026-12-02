# Data Model: Spend by Member

No new persisted entities. The card is a read model over household expenses and current membership.

## Household expense (existing `Transaction`)

Included only when all of the following hold:

| Rule | Source |
|------|--------|
| Assigned to this household | `householdId` equals the path id |
| Not voided | `voidedAt` is null |
| Expense | `type` is `expense` (not income, transfer, or settlement) |
| Selected month | `effectiveAt` in `utcMonthRange(yearMonth)` (UTC) |
| Person | `userId` is the member the spending belongs to |

`amountMinor` is the full stored amount (`BigInt`). It is not divided by `splitOverride` or the household default split. `createdByUserId` is not the person on the card. `currency` on the row is not converted; the response currency is `Household.currency`.

The same rows are the expense half of `householdMonthLedgerWhere`. Their `amountMinor` sum is `getHouseholdCashflowOverview`’s `expenseTotalMinor`.

## Current member (existing `HouseholdMembership`)

| Rule | Source |
|------|--------|
| This household | `householdId` |
| Current | `status` is `active` |
| Identity | related `User.displayName` and `User.email` |

Every current member is a line. Pending `HouseholdInvite` rows are not lines.

## Former payer

A `User` who is not an active member of this household and whose included expenses for the month sum to a value other than `0n`. A former member with no included expenses, or an included sum of `0n`, is absent. Status `left` is the usual case; the rule is “not active,” not a separate table.

## Spend-by-member line (response only)

| Field | Meaning |
|-------|---------|
| `userId` | Person the included expenses belong to. Not shown on the card. |
| `label` | `householdMemberLabel`: trimmed display name, otherwise trimmed email, otherwise `"Member"`. |
| `amountMinor` | Sum of included `amountMinor` for that `userId`, as a decimal string. `"0"` when a current member has none. |

Lines are ordered by amount descending, then `label` (`localeCompare`), then email (empty when missing), then `userId`.

## Card total (response only)

| Field | Meaning |
|-------|---------|
| `yearMonth` | Requested `YYYY-MM` |
| `currency` | `Household.currency` |
| `totalMinor` | Sum of line `amountMinor` values, as a decimal string. Equals the household expense total for that month. |
| `members` | The ordered lines, including current members at zero |

## Invariants

1. Each included expense contributes its full `amountMinor` to exactly one line: `Transaction.userId`.
2. Sum of line amounts = `totalMinor` = household cashflow `expenseTotalMinor` for that household and month.
3. Income, personal-only rows (`householdId` null), other households, transfers, settlement rows, and voided rows contribute nothing.
4. Split shares do not change any line or `totalMinor`.
5. Reading the card does not write transactions, memberships, splits, or settlements.
6. Two active members receive the same `members` and `totalMinor` for the same household and month.
7. A non-member, including a former member and a pending invitee, cannot read the card.

## State transitions

None. Expense and membership changes already exist. The next read reflects them: voiding or editing an expense changes that person’s sum and `totalMinor`; leaving the household removes a zero line and keeps a non-zero line as a former payer.
