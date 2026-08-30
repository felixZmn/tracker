# Data Model: Recurring Background Scheduler

Amounts remain **integer minor units** (`BIGINT`). This document describes **deltas** relative to [002 data-model](../002-dashboard-household-recurring/data-model.md).

## Entity changes

### RecurringDefinition (extended)

| Field | Type | Rules |
|-------|------|--------|
| `generationWarning` | `String?` | Nullable. Set when scheduled generation skips due to a recoverable precondition (e.g., archived linked account or category). Cleared to `null` when a subsequent scheduled run successfully creates an occurrence for that definition. Max length 500; sanitize at trust boundary like other user-visible text. **Not** set for inactive/deleted definitions or for months outside catch-up lookback. |

**Existing fields unchanged**: `userId`, `accountId`, `categoryId`, `dayOfMonth`, `active`, `deletedAt`, household/split/proxy fields, amounts, etc.

**Lifecycle (generation warning)**:

```
[no warning] ──(skip: archived account/category)──► [generationWarning set]
[generationWarning set] ──(successful occurrence created)──► [no warning]
[generationWarning set] ──(user fixes account/category/definition)──► next successful run clears warning
```

**Validation**:
- Warning text MUST NOT include secrets or stack traces.
- Warning is readable by the same actors who can view/edit the recurring definition (owner for personal; any active household member for household-scoped).

### RecurringOccurrence (unchanged)

Unique `(definitionId, yearMonth)` continues to enforce FR-004 idempotency across concurrent scheduler runs.

### Transaction (unchanged)

Created by scheduler with same shape as today’s `runDueRecurring` output (owner, proxy flags, household, split override, effective date from schedule helpers).

## Derived / ephemeral (not stored)

### Scheduler run result

Returned to the internal caller only (not a DB entity):

| Field | Meaning |
|-------|---------|
| `createdCount` | New occurrence+transaction pairs created this run |
| `skippedCount` | Definition/month pairs evaluated but not created (already exists, FR-025 skip, not yet due, outside lookback) |
| `warningCount` | Definitions that received or retained a `generationWarning` this run |

## Indexes

No new indexes required for v1 (`generationWarning` is display-only, not queried globally). Existing `@@index([userId, active])` on `RecurringDefinition` remains sufficient for list UI.

## Migration

1. Add nullable `generationWarning` column to `RecurringDefinition`.
2. Backfill: none (default `NULL` for all existing rows).
