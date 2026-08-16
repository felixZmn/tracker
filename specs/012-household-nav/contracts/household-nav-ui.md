# Contract: Household Navigation UI

Navigation and page composition. **No new money endpoints.** Create household and invite accept stay existing `POST`s; they additionally persist last-used server-side.

## Primary navigation (unchanged labels)

| Item | Href |
|------|------|
| Dashboard | `/dashboard` |
| Households | `/households` |

Phone disclosure and wide horizontal nav both keep these two items (004).

## `/households` (resolver)

| Memberships | Behavior |
|-------------|----------|
| ≥ 1 | `302`/`redirect` to `/households/{primaryId}/dashboard` (append `?month=` when the request had a valid month) |
| 0 | Empty state: create household + incoming invites (`PendingInvites`). No dashboard. |

Primary id = `resolvePrimaryHousehold` ([data-model.md](../data-model.md)).

## Household dashboard

| Item | Contract |
|------|----------|
| Path | `/households/{householdId}/dashboard` |
| Authz | Signed-in **active member**; else not found |
| Side effect | `touchLastUsedHousehold` for this household |
| Switcher | Shown **only if** the user has **more than one** active household. Compact control, secondary to the cashflow overview (not a full-width list). Lists those households by name **including the current household, marked selected**. Native overflow/scroll so many names stay choosable. Navigate to `/households/{id}/dashboard?month={yearMonth}` when a month is selected, else without month. |
| Settings | Link to `/households/{householdId}/settings` (replaces `/households#household-{id}`) |
| Settle | Unchanged `/households/{householdId}/settle?month={yearMonth}` |
| Incoming invites | Compact `PendingInvites` notice on this page (not a second dashboard) |
| Not on this page | `HouseholdPanel` members/split/create as primary content |

Month control stays `MonthSwitcher` with `basePath=/households/{householdId}/dashboard`.

## Household settings (new)

| Item | Contract |
|------|----------|
| Path | `/households/{householdId}/settings` |
| Authz | Signed-in **active member**; else not found |
| Side effect | `touchLastUsedHousehold` for this household |
| Content | This household’s members, default split, **outgoing** invites, leave (self-exit), remove (another member), **create household** |
| Must not | Incoming invites to other households |

After **successful create**, client or server MUST send the user to `/households/{newId}/dashboard`.

After **successful leave** (the signed-in user exits this household), client or server MUST send the user to `/households` (the resolver: remaining dashboard or empty state). MUST NOT remain on this settings page or this household’s dashboard. MUST NOT send them to the personal `/dashboard`.

After **successful remove of another member**, the user MUST remain on this household’s settings.

If the user is no longer a member, the next GET of this path MUST fail closed. Live kick is out of scope.

## Settle (existing path)

| Item | Contract |
|------|----------|
| Path | `/households/{householdId}/settle` |
| Side effect | `touchLastUsedHousehold` (in addition to existing 011 behavior) |

## Invite accept (existing APIs)

| Method | Path | After success |
|--------|------|----------------|
| POST | `/api/v1/invites/{inviteId}/accept` | Persist last-used; UI opens `/households/{householdId}/dashboard` |
| POST | `/api/v1/invites/token/{token}/accept` | Same |

Token invite page MUST NOT remain on `router.push("/households")` alone unless the resolver would land on that new dashboard (service must have set last-used). Prefer an explicit dashboard URL.

## Existing APIs (reuse, no new last-used route)

| Method | Path | Use |
|--------|------|-----|
| GET | `/api/v1/households` | Switcher names (or RSC `listHouseholdsForUser`) |
| POST | `/api/v1/households` | Create from settings / empty state; service sets last-used |
| GET/POST/DELETE | existing members, split-ratios, invites | Settings page only |

## Authz

Non-member GET dashboard or settings → not found / generic deny (same as today’s household dashboard). Switcher never includes households the user does not belong to.
