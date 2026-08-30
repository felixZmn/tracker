# Data Model: Recurring Settings UX, Editing & Transfers

**Feature**: 016-recurring-settings-improvements | **Date**: 2026-08-30

## Changes to `RecurringDefinition`

| Field | Before | After | Notes |
|-------|--------|-------|-------|
| `kind` | `CategoryKind` (income, expense) | `RecurringDefinitionKind` (income, expense, **transfer**) | Prisma enum migration |
| `categoryId` | required FK | **nullable** | Required when kind ∈ {income, expense}; null when transfer |
| `transferToAccountId` | — | **nullable** FK → Account | Required when kind = transfer; null otherwise |
| `description` | optional | unchanged | Surfaced in UI; copied on generation (already persisted) |
| `accountId` | from account | unchanged | For transfer: **from** account |
| `householdId` | optional | unchanged | Must be null for transfer; **immutable after create** |
| `generationWarning` | optional | unchanged | Extend messages for transfer archived legs |

All other fields (`amountMinor`, `dayOfMonth`, `active`, attribution IDs, `splitOverride`) unchanged.

## Validation rules

### Create

| Kind | Required | Forbidden |
|------|----------|-----------|
| income | title, amountMinor, accountId, categoryId (income), dayOfMonth | household proxy owner, transferToAccountId |
| expense | title, amountMinor, accountId, categoryId (expense), dayOfMonth | — |
| transfer | title, amountMinor, accountId (from), transferToAccountId (to), dayOfMonth | categoryId, householdId, ownerUserId ≠ self |

Cross-cutting:
- `accountId !== transferToAccountId` when transfer.
- From/to accounts same currency and owned by `userId` (acting owner).
- Amount > 0 minor units.

### Patch (edit)

- Updatable: title, description, amountMinor, accountId, categoryId (non-transfer), transferToAccountId (transfer), dayOfMonth, active, ownerUserId (household expense only, same rules as create).
- **Not updatable**: `kind`, `householdId` (server rejects change).
- UI also read-only for kind and household on edit.

### Generation (`processDueMonthsForDefinition`)

**Income/expense** (unchanged): create transaction with `type = kind`, category required, proxy/household fields from definition.

**Transfer**: create transaction with:
- `type: transfer`
- `accountId` = definition.accountId (from)
- `transferToAccountId` = definition.transferToAccountId
- `categoryId: null`, `householdId: null`
- title, description, amountMinor, currency from definition
- `userId` = definition.userId (personal owner)

**Archived links**:
- Income/expense: warn if account or category archived (existing).
- Transfer: warn if **either** from or to account archived; message names which leg failed.

## Entity relationships

```text
RecurringDefinition
  ├── kind: income | expense | transfer
  ├── account ──────────► Account (from / primary)
  ├── transferToAccount ► Account? (to; transfer only)
  ├── category ─────────► Category? (null for transfer)
  ├── household ────────► Household? (null for transfer)
  └── occurrences ──────► RecurringOccurrence → Transaction
```

## State transitions

| Action | Definition | Past occurrences | Future generation |
|--------|------------|------------------|-------------------|
| Patch amount/title/etc. | Updated | Unchanged txs | Uses new values |
| Pause (`active: false`) | Updated | Unchanged | Skipped |
| Delete (soft) | `deletedAt` set | Unchanged | Skipped |
| Clear description | Updated | Unchanged | No description on new txs |

## API DTO (`ApiRecurringDefinition`)

Add:
- `kind: "income" | "expense" | "transfer"`
- `transferToAccountId: string | null`
- `categoryId: string | null`

Serialize rules: include `transferToAccountId` only when kind is transfer; list view may show `from → to` account names via server-side join or client account map.

## Out of scope (data model)

- Changing kind or household on existing row (delete + recreate).
- Household recurring transfers.
- End-date / recurrence frequency other than monthly day-of-month (unchanged from 002).
