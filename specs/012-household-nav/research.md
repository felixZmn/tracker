# Research: Household Navigation

## Decision: Last-used lives on `User.lastUsedHouseholdId`

**Decision**: Add nullable `User.lastUsedHouseholdId` (`String?`, FK to `Household`, `onDelete: SetNull`). Resolve at read: if the id is missing or the user is not an **active** member, ignore it and use the stable fallback. Write when the user opens dashboard, settings, or settle (after membership check), and inside existing `createHousehold` / `acceptInvite` / `acceptInviteByToken` on success.

**Rationale**: Spec requires memory **across visits** on this account (clarify A) and SR-002 (other people on the same browser must not read it as this user’s household after sign-out). An account-scoped column survives devices and is cleared from the browser on logout because it is not a cookie.

**Alternatives considered**:
- Cookie / localStorage: fails SR-002 (another person could see the last household id) and is not cross-device.
- Auth.js JWT claim: session-shaped, awkward to update on every household page, still not a durable account preference without extra session plumbing.
- `HouseholdMembership.isPrimary`: household-wide or extra write on every membership row; spec is per-user last-used, not a shared “primary” flag.

## Decision: `/households` resolves; nav href stays `/households`

**Decision**: Keep `PRIMARY_NAV_ITEMS` Households → `/households`. That page (RSC) loads active memberships + `lastUsedHouseholdId`, runs `resolvePrimaryHousehold`, and `redirect`s to `/households/{id}/dashboard` (forward `?month=` when present) or renders the empty state (create + incoming invites).

**Rationale**: 004 requires the same two primary destinations. A static href works for phone and wide nav without fetching households in `AppShell`. Bookmarks to `/households` still work.

**Alternatives considered**:
- Compute href in the shell: needs a client fetch or session injection; duplicates resolve logic.
- Replace nav label with the household name: rejected by spec (label stays “Households”).

## Decision: Settings at `/households/{id}/settings`

**Decision**: New member-gated page. Relocate today’s per-household management (`HouseholdPanel` members, default split, outgoing invites, leave/remove) here, plus **create household**. Dashboard “Members” (today `#household-{id}` on the list page) becomes this settings link. Incoming `PendingInvites` stay off this page.

**Rationale**: FR-006 / FR-007 / clarify: incoming invites are dashboard/empty-state only. Create on settings + empty state (no third page).

**Alternatives considered**:
- Keep a global `/households` list as settings hub: would restore the old landing.
- Separate `/households/new`: extra destination the spec allowed but did not require.

## Decision: Switcher is dashboard-only links; opening a household page updates last-used

**Decision**: If `memberships.length > 1`, show a compact name control on the **household dashboard** (secondary to the cashflow overview; not a full-width list). List current households from `listHouseholdsForUser`, **including the household being viewed**, marked selected. Use native overflow/scroll so many names stay choosable. Choosing one navigates to `/households/{id}/dashboard?month={current}` when a month is selected. The destination page’s `touchLastUsedHousehold` is what persists primary. Opening the list without navigating does not write (FR-014). Settings and settle also touch last-used but do **not** duplicate the switcher (spec: switcher on the dashboard).

**Rationale**: FR-004/005. Links avoid a last-used PATCH API. Preserving `?month=` matches the spec edge case.

**Alternatives considered**:
- Switcher on settings/settle too: not required; dashboard is the Households landing.
- Client PATCH last-used then navigate: extra route for the same write the RSC already does.

## Decision: Stable fallback is remaining household ids, sorted ascending

**Decision**: `resolvePrimaryHousehold({ lastUsedId, membershipIds })`: if `lastUsedId` is in `membershipIds`, use it; else if memberships exist, use `membershipIds.slice().sort()[0]` (lexicographic household id); else `null` (empty state).

**Rationale**: Spec: same household on repeated visits until switch or memberships change; example “ordering by household identity”. Ids are stable; `joinedAt desc` (today’s list order) would jump when the user joins another household.

**Alternatives considered**:
- Newest membership: changes when they join, so Households would surprise them.
- Household name: collisions and rename churn.

## Decision: Incoming invites reuse `PendingInvites` on dashboard + empty state

**Decision**: Mount existing `PendingInvites` on `/households` empty state and on the household dashboard (compact notice above or beside the overview, not a second dashboard). After accept, client navigates to `/households/{householdId}/dashboard` (accept APIs already return enough to know the id, or follow `/households` resolver which will now see last-used set server-side). Token invite page currently `router.push("/households")` — after accept that redirect still works **if** the service set last-used; prefer explicit `/households/{id}/dashboard` for FR-009.

**Rationale**: Clarify: dashboard notice, not settings. Reuse the existing accept/decline UI (constitution V).

**Alternatives considered**:
- New invite banner component: duplicate of `PendingInvites`.
- Settings-only incoming list: rejected in clarify.

## Decision: Touch last-used in pages + create/accept services, not a public API

**Decision**: `touchLastUsedHousehold(userId, householdId)` updates the column only after an active-membership check (no-op / ignore if not a member). Call from dashboard, settings, and settle RSCs. Call from `createHousehold` and accept-invite services on success.

**Rationale**: FR-014. Keeps last-used off the wire (no extra DTO for other users to probe).

**Alternatives considered**:
- `PATCH /api/v1/me/last-used-household`: extra authz surface; not needed if navigation always hits an RSC.

## Decision: After leave, navigate to `/households`; after remove-other, stay on settings

**Decision**: **Leave** = the signed-in user exits this household (008 self-DELETE). On successful leave from settings, the client MUST `router.push("/households")` (or equivalent server redirect). The resolver then opens a remaining household’s dashboard or the empty state. Do not stay on that household’s settings/dashboard; do not send the user to the personal Dashboard. Stale `lastUsedHouseholdId` is ignored at resolve time.

**Remove** = the signed-in user takes **another** member off this household’s roster. On success they MUST remain on this household’s settings.

If another member removes this user, the **next** GET of that household’s dashboard or settings fails closed (`notFound` / generic deny). This feature does **not** add live or push kick while they sit on the page.

**Rationale**: FR-015 / SC-007 / SC-008. Reusing the Households landing after self-exit matches choosing Households in the nav. Navigating away after removing someone else would interrupt roster work.

**Alternatives considered**:
- Treat leave and remove as the same navigation: would bounce the actor off settings after removing a flatmate.
- Live/websocket kick when someone else removes you: extra complexity; next-request fail-closed is enough (SR-003).
- Redirect leave to `/dashboard` (personal): mixes personal and household destinations.
