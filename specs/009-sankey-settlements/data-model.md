# Data Model: Personal Sankey Settlements

No persistent schema changes. Settlement rows, `SettlementTransfer`, and `Household.name` already exist. This feature only changes how personal month aggregates are derived.

## Entities (existing ledger)

### Settlement Ledger Entry (`Transaction` where `type = settlement`)

| Field | Role |
|-------|------|
| userId | Owner; only this user’s rows enter personal cashflow/trends |
| amountMinor | Positive integer minor units |
| effectiveAt | UTC month bucket (same as other personal txs) |
| voidedAt | Null → include; set → omit |
| householdId | Grouping key for Sankey nodes; may be null if household was deleted |
| settlementTransferId | Required for direction; skip row if missing |
| settlement.status | **Ignored** (stale still included) |

### SettlementTransfer

| Field | Role |
|-------|------|
| fromUserId | Payer → this user’s row is **paid** (expense) |
| toUserId | Recipient → this user’s row is **received** (income) |

### Household (label only)

| Field | Role |
|-------|------|
| name | Displayed on personal Sankey node; read via the transaction’s household relation, not via current membership |

Ordinary `income` / `expense` transactions are unchanged (full household payment stays in its category).

## Derived view: Personal Cashflow Overview

Same DTO as today. Semantics for **personal** GET only:

| Field | Rule |
|-------|------|
| incomes | Ordinary income categories **plus** one node per household with received > 0 |
| expenses | Ordinary expense categories **plus** one node per household with paid > 0 |
| incomeTotalMinor | Sum of ordinary income + all received |
| expenseTotalMinor | Sum of ordinary expense + all paid |
| leftoverMinor | `incomeTotal − expenseTotal` (signed; 003 layout unchanged) |

Settlement node labels (canonical):

- Received: `Settlements received — {householdName}` (or `Settlements received` if no name)
- Paid: `Settlements paid — {householdName}` (or `Settlements paid` if no name)

These strings can be long. The personal Sankey MUST keep the **full** label visible on the corresponding side (left for received, right for paid); other side labels MUST also remain unclipped (spec FR-014).

Transfers (`type=transfer`) remain excluded.

## Derived view: Personal Trend Month

| Field | Rule |
|-------|------|
| incomeTotalMinor | Same personal income total as cashflow for that UTC month |
| expenseTotalMinor | Same personal expense total as cashflow for that UTC month |

No per-household breakdown on trends.

## Household views (unchanged)

Household cashflow and household trends continue to sum household-scoped `income` and `expense` only. Personal settlement legs MUST NOT appear.

## Validation / invariants

- Received and paid for the same household are two nodes, never netted.
- Zero combined amount for a `(householdId, direction)` emits no node.
- Voided rows do not affect totals.
- Left Sankey total = incomeTotal + shortfall(if leftoverMinor < 0); right = expenseTotal + leftover(if leftoverMinor > 0).

## State transitions

None. Aggregates are rebuilt per request from non-voided personal ledger rows.
