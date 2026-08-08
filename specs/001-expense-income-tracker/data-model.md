# Data Model: Expense & Income Tracker

Amounts are **integer minor units** (`amountMinor: bigint`) with an ISO 4217 `currency` code. Never float.

## Entities

### User

| Field | Rules |
|-------|--------|
| id | Stable internal id |
| oidcSubject | Unique issuer+subject (or provider subject) from OIDC |
| email | From OIDC claims when present; used for household invites |
| displayName | From OIDC or user-editable profile |
| currency | ISO code; set during onboarding |
| currencyLocked | `true` after first personal (non-settlement) transaction |
| createdAt / updatedAt | Auditing |

**Notes**: No local password. Soft identity link on first successful OIDC login.

### Account

| Field | Rules |
|-------|--------|
| id | |
| userId | Owner; authz boundary |
| name | Required, non-empty |
| currency | MUST equal owner's `User.currency` in v1 |
| isDefault | At most one `true` per user; used as settlement posting account |
| archivedAt | Optional soft archive; archived accounts cannot take new txs |

**Settlement account resolution**: prefer `isDefault = true` and not archived; else oldest active account by `createdAt` ascending. If none, member cannot be included in a successful settle.

### Category

| Field | Rules |
|-------|--------|
| id | |
| userId | Owner (personal categories in v1) |
| name | Required |
| kind | `income` \| `expense` |
| archivedAt | Optional |

### Transaction

| Field | Rules |
|-------|--------|
| id | |
| userId | Owner of the personal ledger entry |
| accountId | Must belong to `userId` |
| categoryId | Must belong to `userId` (settlement may use system category) |
| type | `income` \| `expense` \| `settlement` |
| title | Required |
| description | Optional |
| amountMinor | `> 0` integer minor units (sign implied by type / settlement direction) |
| currency | Must match account currency |
| effectiveAt | Date/time used for month bucketing and split version lookup |
| householdId | Optional; set when tagged to a household |
| splitOverride | Optional JSON map `userId → weight` summing to 100% (or rational weights totaling 1); only if `householdId` set |
| settlementId | Optional link when `type = settlement` |
| settlementTransferId | Optional link to pairwise transfer |
| voidedAt | Set when replaced by re-settle or explicit void |
| createdAt / updatedAt | |

**Validation**:
- Personal create/edit: title, amount, category, account required.
- Household tag: user must be accepted member; currencies must match household.
- Currency lock: creating first non-settlement personal tx sets `User.currencyLocked`.

### Household

| Field | Rules |
|-------|--------|
| id | |
| name | Required |
| currency | Immutable after creation in v1 |
| createdByUserId | |
| createdAt | |

### HouseholdMembership

| Field | Rules |
|-------|--------|
| id | |
| householdId | |
| userId | |
| status | `active` \| `left` (leave only when FR-023 satisfied) |
| joinedAt | When invite accepted |
| leftAt | Optional |

### HouseholdInvite

| Field | Rules |
|-------|--------|
| id | |
| householdId | |
| inviterUserId | Must be active member |
| inviteeUserId | Existing user; currency must match household to accept |
| status | `pending` \| `accepted` \| `declined` \| `cancelled` |
| createdAt / respondedAt | |

Pending invitees are **not** members and **not** in active split.

### SplitRatioVersion

Historized default household split.

| Field | Rules |
|-------|--------|
| id | |
| householdId | |
| effectiveFrom | Inclusive timestamp |
| effectiveTo | Exclusive; null = current |
| createdByUserId | |
| createdAt | |

### SplitRatioShare

| Field | Rules |
|-------|--------|
| splitRatioVersionId | |
| userId | Must be active member at creation |
| shareBps | Basis points; all shares for a version sum to **10000** (100%) |

**Effective split for a transaction**: if `splitOverride` present, use it; else the `SplitRatioVersion` where `effectiveFrom <= transaction.effectiveAt < effectiveTo` (or `effectiveTo` null).

### Settlement

| Field | Rules |
|-------|--------|
| id | |
| householdId | |
| yearMonth | UTC calendar month `YYYY-MM` |
| status | `active` \| `stale` \| `voided` |
| createdByUserId | |
| createdAt | |
| supersededBySettlementId | Optional, on re-settle |

Only one `active` settlement per `(householdId, yearMonth)`. Edit/delete of included household txs → mark `stale`.

### SettlementTransfer

Pairwise obligation produced by settlement.

| Field | Rules |
|-------|--------|
| id | |
| settlementId | |
| fromUserId | Debtor |
| toUserId | Creditor |
| amountMinor | `> 0` |
| currency | Household currency |

Each transfer generates two personal `Transaction` rows (`type = settlement`)—outflow for debtor, inflow for creditor—linked by `settlementTransferId`, each posted to that member's resolved settlement account.

**Atomicity**: invite accept (+ membership + split version), settle/re-settle (void prior + write transfers/txs), and edit/delete that marks settlement stale MUST run in a single database transaction.

## Relationships

```text
User 1—* Account
User 1—* Category
User 1—* Transaction
User *—* Household (via HouseholdMembership)
Household 1—* HouseholdInvite
Household 1—* SplitRatioVersion 1—* SplitRatioShare
Household 1—* Settlement 1—* SettlementTransfer
Transaction *—0..1 Household
Transaction *—0..1 Settlement / SettlementTransfer
```

## State transitions

### Invite

`pending` → `accepted` | `declined` | `cancelled`  
On `accepted`: create/activate `HouseholdMembership`; create new `SplitRatioVersion` including invitee (ratios supplied at accept must sum 10000 bps).

**Household create**: also create initial `SplitRatioVersion` with creator at 10000 bps.

### Membership leave

Allowed only if no household month that includes this member’s household transactions is unsettled (`active` settlement missing or `stale` for those months). Then `active` → `left`.

### Settlement

`(none)` → `active` on settle  
`active` → `stale` when underlying household txs change  
`active`|`stale` → `voided` on re-settle, replaced by new `active`

## Invariants (must be enforced in services + DB where practical)

1. Sum of `SplitRatioShare.shareBps` per version = 10000.
2. Sum of owed shares for a household tx = `amountMinor`.
3. Sum of member nets for a settlement = 0; sum of transfer amounts consistent with nets.
4. No float columns for money.
5. Household currency equals every active member’s `User.currency`.
6. Personal resource access only for owner; household resources only for active members.
7. At most one `Account.isDefault = true` per user among non-archived accounts.
8. Month buckets for cashflow and settlement use UTC `YYYY-MM`.
