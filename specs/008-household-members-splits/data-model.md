# Data Model: Household Members & Configurable Splits

Deltas relative to [001](../001-expense-income-tracker/data-model.md) and [007](../007-household-proxy-expenses/data-model.md). Amounts and shares remain **integer**: money = minor units (`BIGINT`); split shares = basis points (`shareBps`, total **10000**). No new Prisma models.

## Entities (existing, behavior extended)

### Household Membership

| Field | Rules |
|-------|--------|
| status | `active` \| `left`. Roster lists **active** only. |
| leftAt | Set when transitioning to `left` (leave or remove). |
| userId / householdId | Unique pair; upsert on re-join already exists on invite accept. |

**Leave / remove** (`DELETE`, actor must be active member of the household):

1. Reject **409** if the target is the last active member (FR-011).
2. Reject **409** with named `YYYY-MM` list if any UTC month is unsettled under FR-010 (see below).
3. If optional `shares` provided: must be exactly remaining active members after the target leaves, each `shareBps >= 0` integer, sum **10000**; else reject and write nothing.
4. In one transaction: set target `status=left`, `leftAt=now`; auto-disable household recurring defs for that `userId` (007); close current split version (`effectiveTo=now`); create new `SplitRatioVersion` from supplied shares **or** `scaleRemainingShares`.

**FR-010 blocking month**: unsettled (`no Settlement status=active` for household+UTC `YYYY-MM`) **and** at least one non-voided household **expense** in that UTC month where the target is payer (`Transaction.userId`) **or** listed in the expense’s effective split (override else historized default), including 0% `shareBps`.

### Split Ratio Version / Share

Unchanged storage. Current default = version with `effectiveTo` null.

| Rule | Enforcement |
|------|----------------|
| Sum of `shareBps` = 10000 | Service (`assertShareBpsTotal`) |
| Shares include exactly current **active** members | Service (create split / accept / leave) |
| 0% share allowed | Already allowed; roster still lists the member |
| Historized: past expenses keep version at `effectiveAt` | `getEffectiveShares` unchanged |
| Labels | Not persisted; derived from `User.displayName` else `email` else `"Member"` |

**Scale remaining** (when leave/remove omits `shares`): see [research.md](./research.md) §4. New version `createdByUserId` = actor.

### Household Invite (pending on roster)

Pending, non-expired invites appear on the roster as **not members**. They are not in the current split. Accept still requires the **invitee** to POST a full split including themselves (existing accept + FR-013). Token-link accept already sends `shares`; in-app pending list must do the same with an editable suggestion.

### User (identity for roster)

| Field | Roster use |
|-------|------------|
| displayName | Preferred label |
| email | Fallback label; shown when needed to distinguish people |
| id | `userId` in APIs and shares |

Do not expose session secrets, OIDC subject, or invite tokens on the roster.

## Relationships

```text
Household 1──* HouseholdMembership (active | left)
Household 1──* HouseholdInvite (pending shown on roster)
Household 1──* SplitRatioVersion 1──* SplitRatioShare (userId, shareBps)
User 1──* HouseholdMembership
User 1──* SplitRatioShare
```

## State transitions

```text
Membership:  (none) --accept invite--> active --leave/remove--> left
             left --accept invite again--> active (existing upsert)

Split version: current (effectiveTo null)
  --new default / join / leave-scale / leave-explicit-->
  previous.effectiveTo = now of the successful save; new current from remaining or full member set
  (concurrent valid POSTs: last successful save wins; no merge)
```

## Validation summary

| Rule | Where |
|------|--------|
| Roster / split mutate / leave / remove: active member only | Service + route |
| Last active member cannot exit | membership-service |
| FR-010 expense payer-or-in-split gate | membership-service |
| Optional leave shares: remaining members, sum 10000 | membership-service |
| Scale remainder: integer floor + leftover by ascending userId; R=0 → equalShares | domain/split.ts |
| Invite accept shares: all members after join, sum 10000, includes invitee | invite-service (existing) |
| Confirm leave/remove in product UI | Household members view |
