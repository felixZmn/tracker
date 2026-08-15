# Data Model: Category Expense Trends

No persistent schema changes. Categories and expense transactions already exist. This feature adds a **derived** multi-month view.

## Entities (existing ledger)

### Expense (`Transaction` where `type = expense`)

| Field | Role |
|-------|------|
| userId | Personal chart: only this user’s rows |
| householdId | Household chart: only rows with this household; personal chart still includes the user’s household-tagged expenses at full amount |
| amountMinor | Positive integer minor units; summed, never rewritten |
| effectiveAt | UTC month bucket (same as trends) |
| voidedAt | Null → include; set → omit |
| categoryId | Optional; name comes from related `Category` |
| type | Must be `expense`. `settlement` and `transfer` are out of this view |

### Category

| Field | Role |
|-------|------|
| name | Grouping key and selector label |
| kind | Expense categories only appear because we query expense transactions, not by listing Category rows |

**Uncategorized**: expenses with no category (or missing name) use the label `Uncategorized` — same string as cashflow Sankey nodes.

## Derived view: Category Expense Trend Overview

Returned by personal and household category-trend reads. Same shape; different row filters.

| Field | Rule |
|-------|------|
| currency | Personal: user’s currency. Household: household currency |
| endMonth | Window end (`YYYY-MM`), same as trends `endMonth` |
| months | Consecutive UTC months, length `months` (default 6, max 24), ending at `endMonth` — **same window helper as income vs expenses** |
| defaultCategoryLabel | FR-005: max total in `endMonth`; else max window total; ties by label `localeCompare`. Null if `categories` is empty |
| categories | One series per label that has **at least one** non-zero month in the window. Sorted by label. Each series has `label` + `months[]` with `yearMonth` + `expenseTotalMinor` (decimal string). Missing months are `"0"` |

### Aggregation

```
for each included expense:
  month = UTC YYYY-MM of effectiveAt
  label = category.name ?? "Uncategorized"
  totals[label][month] += amountMinor
```

Omit labels whose window sum is 0. Do not emit income categories. Do not emit settlement node labels.

### Invariants

- For the page-selected month, `categories[i].months[endMonth].expenseTotalMinor` equals the Sankey `expenses[]` node with the same `label` (CR-003). Settlement nodes on the Sankey have no matching category series.
- Sum of all category series in a month **need not** equal that month’s income vs expenses **expense** bar (personal expense bar includes settlement paid).
- Height scale is not part of the DTO; the client uses `max(selected series)` in the window.

## Scope filters

| Chart | Include row if |
|-------|----------------|
| Personal | `userId = session user` AND `type = expense` AND `voidedAt is null` AND `effectiveAt` in window |
| Household | `householdId = path id` AND active membership AND `type = expense` AND `voidedAt is null` AND `effectiveAt` in window |

## State transitions

None. Aggregates are rebuilt per request. Category selection is ephemeral UI state (not stored).
