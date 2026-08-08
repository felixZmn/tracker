# Data Model: Dashboard, Household Overview & Recurring Transactions

Amounts remain **integer minor units** (`BIGINT`) with ISO 4217 `currency`. Never float. This document describes **deltas** relative to [001 data-model](../001-expense-income-tracker/data-model.md).

## Entity changes

### Account (extended)

| Field | Rules |
|-------|--------|
| openingBalanceMinor | `BIGINT`, default `0`; **may be negative**; editable by owner |
| *(existing)* | name, currency (= user currency), isDefault, archivedAt |

**Derived (not stored)**: `currentBalanceMinor` per FR-021:

```
openingBalanceMinor
+ Σ income.amountMinor
+ Σ settlement inflows
+ Σ transfer inflows     # type=transfer AND transferToAccountId = this account
− Σ expense.amountMinor
− Σ settlement outflows
− Σ transfer outflows    # type=transfer AND accountId = this account
```

Exclude rows with `voidedAt != null`. Live all-time (not month-filtered).

**Settlement leg direction** (both payer and receiver store `type=settlement` and `amountMinor > 0`):
- **Outflow**: non-voided settlement tx on this account whose linked `SettlementTransfer.fromUserId === transaction.userId`
- **Inflow**: non-voided settlement tx on this account whose linked `SettlementTransfer.toUserId === transaction.userId`
- Settlement rows without a resolvable transfer link MUST be ignored for balance (should not occur for posted settlements).

**Validation**:
- Create/update opening balance: integer minor units; negative allowed.
- Archived accounts: still show balance if listed; no new transfers/txs.

### Transaction (extended)

| Field | Rules |
|-------|--------|
| type | `income` \| `expense` \| `settlement` \| **`transfer`** |
| accountId | Source account for transfers; must be owned by user |
| transferToAccountId | Required iff `type = transfer`; dest account; same owner; ≠ `accountId`; same currency |
| categoryId | **Nullable** when `type = transfer`; required for income/expense |
| amountMinor | `> 0` |
| householdId | Must be null for transfers (personal only in v1) |
| recurringOccurrenceId | Optional link when created by recurring generation |

**Transfer validation**:
- Both accounts active (not archived), owned by session user, same currency.
- Reject amount ≤ 0, same account, foreign accounts.
- Void/delete: owner sets `voidedAt` on the single transfer row; both accounts’ derived balances MUST match FR-021 as if the transfer were absent (no second compensating row; no partial void).

**Cashflow exclusion**: Sankey and trend bars include only `income` and `expense` (unchanged for settlement; transfers also excluded).

### HouseholdInvite (extended)

| Field | Rules |
|-------|--------|
| inviteeEmail | Required normalized email (lowercase) |
| inviteeUserId | Optional until a User with that email exists / accepts |
| tokenHash | Required for email invites; SHA-256 of raw token; unique |
| expiresAt | Required; default `createdAt + 7 days` |
| emailLastStatus | e.g. `pending` \| `sent` \| `failed` \| `logged` |
| emailLastError | Optional safe message (no secrets) |
| status | `pending` \| `accepted` \| `declined` \| `cancelled` \| treat expired as reject on use |

**Lifecycle**:
1. Member creates invite for any email → pending + token + send email.
2. Recipient opens link → must OIDC sign-in; email must match invite (case-insensitive).
3. If `expiresAt < now` → fail closed.
4. Accept with split shares (existing rules) → membership active; bind `inviteeUserId`.
5. Resend (optional in impl): new token hash + refresh `expiresAt` + re-send.

**Authz**: create = active member; accept/decline = authenticated user whose email matches `inviteeEmail` (case-insensitive); non-members cannot list household invites beyond their own pending.

**Migration from 001**:
1. Add columns with defaults/`NULL` allowed as needed; make `inviteeUserId` nullable.
2. For each existing invite with `inviteeUserId` set: backfill `inviteeEmail` from that user’s email (lowercase).
3. For pending invites that cannot be backfilled (missing email): set `status=cancelled`.
4. For remaining pending invites: if they lack `tokenHash`/`expiresAt`, either generate a fresh token (hash stored, raw not retained) + `expiresAt = now + 7d`, or cancel and require re-invite. Prefer cancel+re-invite if email was never sent with a token.
5. New email-only invites may have `inviteeUserId = null` until accept binds the OIDC user.
6. Accept paths: token route is primary for email invites; legacy `/invites/{inviteId}/accept` remains valid when the session user matches `inviteeUserId` or `inviteeEmail`.

### RecurringDefinition (new)

| Field | Rules |
|-------|--------|
| id | |
| userId | Owner / creator; authz boundary for personal |
| kind | `income` \| `expense` |
| title | Required |
| description | Optional |
| amountMinor | `> 0` |
| currency | Must match account |
| accountId | Owner’s account |
| categoryId | Kind must match definition kind |
| householdId | Optional; if set, user must be active member; currency match |
| splitOverride | Optional JSON; only with household + expense |
| dayOfMonth | Int 1–31 |
| active | Boolean; false stops generation |
| createdAt / updatedAt | |
| deletedAt | Optional soft delete (stops generation) |

No end date in v1. Series continue while `active` and not deleted.

**First month after create/activate**: If the current UTC month’s occurrence date is strictly before today (UTC), skip that month; first occurrence is the next UTC month (FR-025).

**Catch-up (FR-026)**: If the definition was already active on a month’s occurrence date, `occurrenceDate <= today` (UTC), and no occurrence row exists, generate once (idempotent). Does not override FR-025. Limited lookback (e.g. current + previous month) is acceptable.

**Authz**:
- Personal (`householdId` null): only `userId` (owner) may create/list/update/disable/delete.
- Household-scoped: any **active** member of `householdId` may create/list/update/disable/delete (not creator-only).

### RecurringOccurrence (new)

| Field | Rules |
|-------|--------|
| id | |
| definitionId | |
| yearMonth | `YYYY-MM` UTC period key |
| transactionId | Created transaction |
| generatedAt | |

**Uniqueness**: `(definitionId, yearMonth)` unique → idempotent generation.

### Settlement / Who-owes-whom (no new tables)

Preview DTO computed from household txs + splits; status derived from existing `Settlement` rows for that `householdId` + `yearMonth` (`none`→live preview, `active`, `stale`).

## Relationships (delta)

```text
User 1──* Account (openingBalanceMinor)
User 1──* RecurringDefinition
Account 1──* Transaction (as source)
Account 1──* Transaction (as transferToAccount)
RecurringDefinition 1──* RecurringOccurrence 1──1 Transaction
Household 1──* HouseholdInvite (email + tokenHash + expiresAt)
Household 1──* RecurringDefinition (optional)
```

## State transitions

### Invite

`pending` → `accepted` | `declined` | `cancelled`  
Expired pending remains `pending` but accept rejected.

### Recurring definition

`active=true` → generates; `active=false` or `deletedAt` set → no new occurrences. Prior occurrences/transactions retained.

### Transfer

Created → void via owner delete (`voidedAt` set); no partial void; balances recompute from FR-021.

## Household cashflow aggregation

Household Sankey/trends include non-voided household-tagged `income`/`expense` in the household currency. Nodes aggregate by **category name** (collisions across members merge). Months with no household incomes: left side empty/zero; leftover/shortfall still exact.

## Validation summary

| Rule | Enforcement |
|------|-------------|
| Balance formula exact | Server domain `computeAccountBalance` |
| Settlement in/out via SettlementTransfer | Domain + unit fixtures |
| Transfer net zero across user’s accounts | Domain + integration tests |
| Transfer void restores balances | Integration test after delete |
| Transfer not in Sankey/bars | Cashflow/trend queries filter types |
| Invite token unguessable | 256-bit random; store hash only |
| Invite expiry 7d default | `expiresAt` check on accept |
| Invite migration backfill/cancel | Migration SQL + service checks |
| Recurring day 31 → last day | Pure `occurrenceDate(yearMonth, dayOfMonth)` |
| One tx per definition×month | Unique occurrence key |
| Household APIs members only | Existing membership guards |
| Household recurring edit by any member | Service authz + integration test |
