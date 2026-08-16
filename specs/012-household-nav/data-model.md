# Data Model: Household Navigation

No new money fields. One optional preference on the existing `User` row.

## User (extended)

| Field | Role |
|-------|------|
| lastUsedHouseholdId | Nullable. Last household this user used (dashboard, settings, settle, create, or accept-invite). Not a household-wide flag. |

**Relations**: optional FK to `Household`. `onDelete: SetNull` if the household row is deleted.

**Validation**:
- Write only when `userId` has an **active** membership in that household (or just created / just accepted).
- Reads never trust the raw id: `resolvePrimaryHousehold` must confirm it is still in the active membership set.

## Derived: Primary household

Not stored separately. Computed:

```
if lastUsedHouseholdId ∈ activeMembershipIds → lastUsedHouseholdId
else if activeMembershipIds non-empty → min(activeMembershipIds)  // lexicographic id
else → none (empty state)
```

## Household / membership (unchanged)

Active memberships (`status = active`) are the only households that may appear in the switcher or as a redirect target. Left/removed memberships are omitted even if `lastUsedHouseholdId` still points at them.

## Incoming vs outgoing invites (unchanged records)

| Surface | Invites shown |
|---------|----------------|
| Empty state (`/households` with no memberships) | Incoming pending for this user |
| Household dashboard | Incoming pending for this user (notice) |
| Household settings | Outgoing pending for **this** household only |

## State transitions

| Event | lastUsedHouseholdId |
|-------|---------------------|
| Open dashboard / settings / settle (member) | Set to that household |
| Create household (success) | Set to new id |
| Accept invite (success) | Set to that household |
| Open switcher without choosing | Unchanged |
| Open personal dashboard | Unchanged |
| Leave (self-exit) from this household’s settings | Column may still hold the old id; **UI opens `/households` immediately**; resolve ignores the stale id (fallback dashboard or empty) |
| Remove another member from this household | Unchanged (actor still a member of this household) |
| Another member removes this user (user not necessarily on that page) | Column may still hold the old id; **next request** to that household fails closed; resolve ignores the stale id. No live kick. |
| Household deleted while it was last-used (user not on that page) | Column may still hold the old id; **resolve ignores it** (fallback or empty) |
| Sign out | Column stays on the user row (not in the browser) |

## Invariants

- Switcher list = active memberships of the signed-in user only.
- Non-member never receives another household’s dashboard or settings data.
- Split ratios, settlements, and cashflow rows are not rewritten by this feature.
