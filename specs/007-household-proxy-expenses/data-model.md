# Data Model: Household Proxy Expenses

Deltas relative to [001](../001-expense-income-tracker/data-model.md) and [002](../002-dashboard-household-recurring/data-model.md). Amounts remain **integer minor units** (`BIGINT`); never float.

## Entity changes

### Transaction (extended)

| Field | Rules |
|-------|--------|
| userId | **Designated owner/payer** (unchanged meaning). Ledger + settlement “paid by”. |
| createdByUserId | User who recorded the row; required; set at create; immutable |
| updatedByUserId | User who last successfully patched/voided; set at create (= creator) and on each mutation |
| createdViaProxy | Boolean; `true` iff at create `createdByUserId !== userId`; immutable |
| *(existing)* | accountId, categoryId, type, amountMinor, currency, effectiveAt, householdId, splitOverride, voidedAt, … |

**Create validation (proxy)**:
- If `ownerUserId` (API) ≠ session user: require `type=expense`, non-null `householdId`, both users active members of that household; `accountId`/`categoryId` owned by designated owner; currency rules unchanged.
- If owner = session: existing create rules; `createdViaProxy=false`.

**Mutate authz (PATCH/void)**:
- Owner: always (existing), set `updatedByUserId=session`.
- Non-owner: allow only if shared-list rules (research §2); set `updatedByUserId=session`.
- Changing `userId` (reassign owner) on an existing one-off expense: **out of scope** for v1 (deny); use void + recreate if needed.
- Removing `householdId` (untag): allowed per existing edit rules for who may mutate; does not clear `createdViaProxy`.

**GET-by-id authz**:
- Owner: always.
- Non-owner: allow only when shared-list mutate rules pass (same predicate as PATCH/void). Does not expand list endpoints.

**Settlement**: Continue to treat `userId` as payer. Recorder fields MUST NOT affect paid-vs-owed.

### RecurringDefinition (extended)

| Field | Rules |
|-------|--------|
| userId | Designated owner of generated expenses (and owner boundary for personal defs) |
| createdByUserId | Who created the definition |
| updatedByUserId | Who last changed it |
| householdId | Required for proxy-to-other-member; optional as today |
| kind | `income` \| `expense`; **proxy designated-other only for expense + householdId set** |
| accountId / categoryId | Must belong to `userId` (designated owner) |
| active | Auto-set `false` when designated owner leaves the household (FR-014) |

**Authz**:
- Personal (`householdId` null): owner-only create/update/delete (unchanged).
- Household + expense: any active member may create/update/disable/delete; may set `userId` to any **active** member of that household; accounts/categories must match that member.
- Household + income: any active member may manage definition, but `userId` MUST remain an active member and v1 does **not** add cross-member income proxy as a product goal (keep creator-aligned owner unless already allowed by 002; do not expand income-for-others UX).

**Generation**: Unchanged mechanics — create transaction with `userId=definition.userId`, account/category from definition, `householdId` from definition; set `createdByUserId` to a system/sentinel or the definition’s `updatedByUserId` / `createdByUserId` (prefer definition `createdByUserId` for stable “who put the template on the list”; `createdViaProxy = (createdByUserId !== userId)`). Idempotent occurrences unchanged.

### Membership leave (behavioral)

When `HouseholdMembership` transitions to `left` for `(householdId, userId)`:
1. Set `active=false` on all non-deleted `RecurringDefinition` where `householdId` matches and `userId` equals the leaving member.
2. Do not void historical transactions.
3. Proxy create/mutate involving that user via that household fails thereafter (membership overlap check).

## Relationships

```text
User 1──* Transaction(userId)           # owner/payer
User 1──* Transaction(createdByUserId)  # recorder
User 1──* Transaction(updatedByUserId)  # last actor
User 1──* RecurringDefinition(userId)   # designated owner
Household 1──* Transaction (optional tag)
Household 1──* RecurringDefinition (optional scope)
```

## Validation summary

| Rule | Enforcement |
|------|----------------|
| Proxy create requires household + expense | Service + API Zod |
| Account/category belong to designated owner | Service |
| Shared-list mutate only household-tagged or createdViaProxy | Service authz helper |
| Personal untagged self-entered owner-only | Service |
| Leave → auto-disable recurring for that owner in household | Membership service transaction |
| Money still BIGINT minor units | Unchanged |

## Migration notes

1. Add `createdByUserId`, `updatedByUserId`, `createdViaProxy` to `Transaction`.
2. Backfill: `createdByUserId = userId`, `updatedByUserId = userId`, `createdViaProxy = false` for all existing rows.
3. Add `createdByUserId`, `updatedByUserId` to `RecurringDefinition`; backfill both to `userId`.
4. FK to `User` with `onDelete: Restrict` (or Cascade consistent with other attribution FKs—prefer Restrict for createdBy to avoid silent ledger orphaning if user delete is rare; align with `Settlement.createdByUserId` Restrict).
