# Data Model: Default Categories

No money fields. Extend existing `User` and `Category` only.

## User (extended)

| Field | Role |
|-------|------|
| defaultCategoriesProvisionedAt | Nullable timestamp. Set when starter ensure has completed for this user (whether or not rows were inserted). Null means ensure has never completed. |

**Validation**:
- Written only by server-side `ensureStarterCategories` for that `userId`.
- Once non-null, ensure MUST NOT insert the starter catalog again (even if active category count is 0).

## Category (extended)

| Field | Role |
|-------|------|
| id, userId, name, kind, createdAt, updatedAt | Unchanged |
| archivedAt | Nullable. Null = active; non-null = soft-archived (hidden from active lists/pickers). |
| helpText | Optional plain-text guidance for when to use the category. Null/empty = no help. |

**Ownership**: Still personal — `userId` is the sole owner. Household flows continue to use each member’s own categories.

**Validation**:
- `name`: existing sanitize rules (required, max length as today).
- `kind`: `income` \| `expense`.
- `helpText`: optional; when present, sanitized plain text (reject dangerous payloads; max length ~500).
- Uniqueness for **active** categories: at most one active (`archivedAt` null) row per `(userId, name, kind)` — enforce with a partial unique index and/or transactional skip during ensure.
- Soft-archive sets `archivedAt = now()`; does not hard-delete the row.

## Starter catalog (not a DB table)

Logical constant list of 18 triples `(name, kind, helpText)` used only at ensure time. After insert, rows are ordinary `Category` records (FR-006).

| Count | Kind |
|-------|------|
| 4 | income — Salary, Side income, Investments, Other income |
| 14 | expense — Groceries … Gifts & donations (see spec FR-003) |

Help text MUST satisfy FR-003a intents (especially Subscriptions → SaaS/tools; Utilities → household utilities + VPS/hosting). Every starter `helpText` is non-empty.

## Ensure algorithm (state)

`count(categories for user)` means **all** category rows for that user (**including** soft-archived). Soft-archived rows still prove the user already had categories / already used the feature.

```
if user.defaultCategoriesProvisionedAt != null:
  return
in transaction (lock user row / serialize concurrent ensure for this userId):
  if count(ALL categories for userId) == 0:
    insert each starter row (skip if active name+kind already exists)
  set user.defaultCategoriesProvisionedAt = now()
```

### Transitions

| Prior state | Action | Result |
|-------------|--------|--------|
| flag null, 0 category rows | ensure | 18 starters + flag set |
| flag null, N>0 category rows (active or archived) | ensure | no inserts + flag set |
| flag set, any count | ensure | no-op |
| flag set, user soft-archived all active categories | ensure | no-op (empty-by-choice) |

## Relationships

- `User` 1—* `Category` (unchanged).
- Starter provisioning does not create household-scoped categories.
