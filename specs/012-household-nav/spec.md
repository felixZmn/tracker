# Feature Specification: Household Navigation

**Feature Branch**: `012-household-nav`

**Created**: 2026-08-16

**Status**: Draft

**Input**: User description: "please adjust the navigation of the app. the user should see the dashboard of the primary household when he cklicks on \"households\". on this page the user should have a subtle option to switch to other households if there are more than one. the settings of a household should be an dedicated page / option. on this page can also be the option to create a new household, but this can also be a seperate page - whatever fits better."

## Clarifications

### Session 2026-08-16

- Q: Where do incoming household invites appear when the user already belongs to a household? → A: Compact notice on the household dashboard (plus empty state). This household’s settings keep outgoing invites only.
- Q: How long is the primary / last-used household remembered? → A: Across visits on this signed-in account until the user switches or that membership is gone.
- Q: Which actions count as using a household (updating last-used / primary)? → A: Any view for that household (dashboard, settings, settle) plus successful create or accept-invite.
- Q: Where does the user land immediately after creating a household or accepting an invite? → A: That household’s dashboard.
- Q: Where does the user go immediately after leaving or being removed from the household whose settings they are on? → A: After they **leave** (self-exit), the Households landing (remaining household dashboard, or empty state if none). After they **remove another member**, they stay on that household’s settings. If someone else removes them, the next request to that household fails closed (no live kick).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Households Opens the Primary Household Dashboard (Priority: P1)

A signed-in user who belongs to at least one household chooses **Households** in the main app navigation (the same control on phone and on wider layouts). They land on that household’s **dashboard** — the cashflow overview they already use for a household — not on a list of households or a members/settings dump. The household that opens is their **primary** household: the one they last used for household views, or a stable fallback if they have never chosen.

If they belong to **no** household, Households still works: they see a clear empty state where they can create a household and act on any pending invites, without a broken dashboard.

**Why this priority**: Today Households is a management list. The user’s actual need when they click Households is to see shared cashflow. Landing on the dashboard is the whole navigation change.

**Independent Test**: As a member of one household, choose Households from the main nav; confirm the household dashboard for that household is shown. As a user with no households, choose Households and confirm an empty state with create (and pending invites if any), not a dashboard.

**Acceptance Scenarios**:

1. **Given** a signed-in user who is an active member of exactly one household, **When** they choose Households in the main navigation, **Then** they see that household’s dashboard (same overview as today’s household dashboard for that household).
2. **Given** a signed-in user who is an active member of more than one household and has previously opened one of them, **When** they choose Households on a later visit, **Then** they see the dashboard of the household they last used (not only within the same browser session).
3. **Given** a signed-in user with more than one household who has never opened a household view in this product (no last-used household), **When** they choose Households, **Then** they see the dashboard of one of their households chosen by a stable, documented fallback (not a random household each time).
4. **Given** the user’s last-used household is no longer one they belong to, **When** they choose Households, **Then** they see the dashboard of a remaining household via the same fallback (not an error and not another member’s household).
5. **Given** a signed-in user with no active household memberships, **When** they choose Households, **Then** they see an empty state that lets them create a household and see pending incoming invites, and they do not see another user’s household dashboard.
6. **Given** phone-width or wider layout, **When** they choose Households from the existing primary navigation, **Then** the destination is the same as in the scenarios above (only the landing content changes, not which nav item exists).

---

### User Story 2 - Subtle Switch When There Is More Than One Household (Priority: P1)

On the household dashboard, a user who belongs to **more than one** household can switch to another household they belong to without going back to a full list page. The switcher is **compact and secondary** to the cashflow overview (not a full-width household list or a second dashboard). After they switch, that household becomes the one Households will open next (it is now primary). If they belong to only one household, no switcher is shown.

**Why this priority**: Multi-household users still need to reach the others; a loud list would undo the dashboard-first landing.

**Independent Test**: As a member of two households A and B, land on A’s dashboard, switch to B, confirm B’s dashboard; choose Households again and land on B. As a member of only A, confirm no household switcher.

**Acceptance Scenarios**:

1. **Given** the user is an active member of two or more households, **When** they view a household dashboard, **Then** they have a compact control (secondary to the cashflow overview) to pick another household they belong to.
2. **Given** that switcher, **When** they choose another household, **Then** they see that household’s dashboard and it becomes the household Households will open next.
3. **Given** the user is an active member of exactly one household, **When** they view that household’s dashboard, **Then** there is no household switcher (nothing that implies other households). See FR-004.
4. **Given** the switcher, **When** the user inspects it, **Then** it lists only households they currently belong to (names they already know from the product), **including the household they are viewing, marked as current**, not households they left or were removed from, and not households they were never in.
5. **Given** the user is on household A’s dashboard and then opens household B’s settings or settle view, **When** they later choose Households, **Then** they see household B’s dashboard (last-used follows that household view).
6. **Given** the user only opens the switcher and does not pick a different household, **When** they later choose Households, **Then** last-used is unchanged.

---

### User Story 3 - Dedicated Household Settings (Priority: P1)

Managing a household (members, default split, invites, leave, remove, and similar) is **not** the Households landing. From the household dashboard, the user can open a **dedicated settings** view for **that** household. Settings stays member-only. Creating a **new** household is offered on this settings view (and on the empty state when they have none), so there is no extra “create-only” page unless that would be clearer for someone with no households — the empty state covers that case.

**Why this priority**: Dashboard-first only works if management has a clear home; stuffing members and splits on the dashboard would hide cashflow again.

**Independent Test**: From a household dashboard, open settings; confirm members, split, and invite actions for that household are there (not on the dashboard landing). Create a household from settings (or from the empty state if none exist); confirm they land on the new household’s dashboard. Leave this household → Households landing. Remove another member → still on this household’s settings.

**Acceptance Scenarios**:

1. **Given** the user is viewing a household dashboard, **When** they look for household management, **Then** they find a dedicated settings option for **this** household (not a combined dump of every household).
2. **Given** they open that settings view, **When** they manage members, default split, outgoing invites, leave (self-exit), or remove another member, **Then** those actions apply only to this household and remain available as they are today in meaning (this feature moves them, it does not change split or settlement math).
3. **Given** the household dashboard, **When** viewing the main cashflow overview, **Then** members, split editors, and create-household forms are not the primary content of that page.
4. **Given** the user is on household settings, **When** they want another shared household, **Then** they can create a new household from that view without returning to a separate household list.
5. **Given** the user has no households, **When** they are on the Households empty state, **Then** they can create a household there (settings is not required first).
6. **Given** they create a household, **When** creation succeeds, **Then** they are taken immediately to that household’s dashboard, and it is the household Households will open next.
7. **Given** the user confirms **leave** (self-exit) from the household whose settings they are viewing, **When** that action succeeds, **Then** they are taken immediately to the Households landing: another remaining household’s dashboard, or the empty state if they have no memberships left — not a settings page for the household they just left, and not the personal Dashboard.
8. **Given** the user **removes another member** from that household’s settings, **When** that action succeeds, **Then** they remain on that household’s settings with the roster updated; they are not sent to the Households landing or the personal Dashboard.

---

### User Story 4 - Invites Still Reachable After the List Page Goes Away (Priority: P2)

Pending **incoming** invites (the user was asked to join) must not disappear just because Households no longer lists every household. They remain visible on the empty state. When the user already has a household, a **compact notice on that household’s dashboard** lets them see and accept or decline without hunting. A household’s **settings** still lists only **outgoing** invites for **that** household (not incoming invites to other households).

**Why this priority**: Invites are how new members join; losing them would break household growth. Secondary to the dashboard landing.

**Independent Test**: With a pending incoming invite and no memberships, open Households and accept from the empty state; confirm they land on that household’s dashboard. With a pending incoming invite and an existing membership, open Households (the household dashboard) and confirm the invite notice is visible there; household settings for that membership still show only that household’s outgoing invites.

**Acceptance Scenarios**:

1. **Given** the user has a pending incoming household invite and no active memberships, **When** they choose Households, **Then** the invite is visible on the empty state and they can accept or decline it.
2. **Given** the user has a pending incoming invite **and** at least one household, **When** they choose Households, **Then** a compact notice on the household dashboard (not a second dashboard) shows that invite and they can accept or decline it there (they do not need household settings or a guessed address).
3. **Given** a household’s settings view, **When** that household has outgoing pending invites, **Then** those invites remain listed for that household as they do today on the members/settings surface. Incoming invites to **other** households MUST NOT appear on this household’s settings.
4. **Given** they accept an incoming invite, **When** acceptance succeeds, **Then** they are taken immediately to that household’s dashboard, and it becomes last-used / primary.

---

### Edge Cases

- User belongs to many households: the switcher stays fully choosable (native overflow or scroll of the compact control); it does not take over the dashboard.
- Last-used household was deleted or the user left: fall back to another membership; do not show a not-found dashboard as the Households landing.
- User is not a member of the household in the address they open: deny as today (no data leak); Households nav still lands on a household they **do** belong to, or the empty state.
- Only one household: no switcher; settings still available.
- Brand/home and personal **Dashboard** navigation are unchanged (personal dashboard stays the personal overview).
- Phone and wide primary navigation both keep a Households item; only the landing changes.
- Create household with invalid name or currency still fails closed with a clear error (existing create rules); this feature does not change household currency or split initialization.
- After the user **leaves** (self-exit) from that household’s settings, they MUST be taken **immediately** to the Households landing (a remaining household’s dashboard, or the empty state). They MUST NOT remain on that household’s settings or dashboard, and MUST NOT be sent to the personal Dashboard.
- After the user **removes another member**, they MUST remain on that household’s settings.
- If another member removes this user (or membership is otherwise gone while they still have that household’s address open), the **next request** to that household’s dashboard or settings MUST fail closed (no household data). Live or push “kick” while they sit on the page is **out of scope**.
- After leave, the next Households nav click uses the same landing (stale last-used for the left household is ignored).
- After create or accept-invite, the user is not left on the empty state or the previous household’s dashboard.
- Incoming invite while already a member: notice on the dashboard they land on; not on that household’s settings.
- Opening the personal dashboard does not change which household is primary.
- Month selection on a household dashboard may stay the selected month when switching households in the same visit (so the user is not silently reset to a different month); if no month was selected, keep today’s default (current UTC month).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Choosing **Households** in the main app navigation MUST open the **dashboard of the user’s primary household** when they have at least one active household membership.
- **FR-002**: The primary household MUST be the household the user last used, remembered **across visits** for that signed-in user until they switch to another household or that membership is gone. If none is stored, or it is no longer a household they belong to, the product MUST pick one remaining household using a **stable** fallback (the same household on repeated visits until the user switches or memberships change).
- **FR-003**: If the user has **no** active household memberships, choosing Households MUST show an empty state (create household + incoming invites), not another person’s household and not a broken dashboard.
- **FR-004**: A household dashboard MUST offer a compact control, secondary to the cashflow overview (not a full-width household list or a second dashboard), to switch household **only when** the user has more than one active membership. Switching MUST show that household’s dashboard and MUST make it primary for the next Households navigation.
- **FR-005**: The switcher MUST list only the user’s current households, **including the household they are viewing, marked as current**. It MUST NOT appear when they have exactly one household (visibility is FR-004).
- **FR-006**: Each household MUST have a **dedicated settings** view, reachable from that household’s dashboard, for managing that household (members, default split, **outgoing** invites, leave, remove, and equivalent actions already offered on today’s household management surface).
- **FR-007**: Household settings and create-household MUST NOT be the primary content of the household dashboard.
- **FR-008**: Users MUST be able to **create a new household** from the household settings view and from the no-household empty state. A separate create-only page is not required.
- **FR-009**: After a successful create **or accept-invite**, the product MUST open that household’s **dashboard immediately**. That household MUST become primary (Households will open it next).
- **FR-010**: Pending **incoming** invites MUST be visible and actionable on the Households empty state when the user has no memberships, and as a **compact notice on the household dashboard** (not a second dashboard) when they already have a household. Outgoing pending invites for a household MUST remain on that household’s settings. Incoming invites MUST NOT be listed on another household’s settings.
- **FR-011**: Personal Dashboard in the main navigation MUST continue to open the **personal** dashboard. This feature MUST NOT replace personal Dashboard with a household view.
- **FR-012**: Existing household dashboard meaning (cashflow overview, month control, who-owes-whom, settle entry) MUST remain; this feature changes **how the user arrives** and where **management** lives, not settlement or split arithmetic.
- **FR-013**: Phone-width and wider primary navigation MUST keep Households as a primary destination (same destinations as today: Dashboard and Households); only the Households landing changes.
- **FR-014**: Last-used MUST update when the user opens that household’s **dashboard, settings, or settle** view, and when they **successfully create** that household or **accept an invite** into it. Seeing a household only in the switcher list MUST NOT change last-used. Opening the personal dashboard MUST NOT change last-used.
- **FR-015**: After the user **successfully leaves** a household (self-exit from that household’s settings), the product MUST send them **immediately** to the Households landing: the dashboard of a remaining household they still belong to, or the empty state if they have none. It MUST NOT leave them on a settings or dashboard page for the household they just left, and MUST NOT send them to the personal Dashboard. After the user **removes another member**, they MUST remain on that household’s settings. If the user is no longer a member, the next request to that household’s dashboard or settings MUST fail closed (no household data); live kick is out of scope.

### Security Requirements

- **SR-001**: Household dashboards, settings, and switcher lists MUST be visible only to the signed-in user for households they **actively belong to**. A non-member MUST NOT see that household’s dashboard, settings, members, splits, or invites.
- **SR-002**: Last-used / primary household is a **per-user** preference remembered across visits. Other members MUST NOT see or change which household is primary for this user. Signing out MUST NOT leave that preference readable by another person on the same browser as this user’s household identity.
- **SR-003**: Opening a household address the user does not belong to MUST fail closed (no household data in the response). Errors MUST stay generic.
- **SR-004**: Create, invite, leave, and remove remain authorized as they are today (signed-in; membership rules unchanged). This feature MUST NOT widen who can manage a household.

### Key Entities

- **Primary household (per user)**: The household that opens when the user chooses Households; last used when they opened that household’s dashboard, settings, or settle view, or successfully created it or accepted its invite; remembered across visits, with a stable fallback among current memberships.
- **Household dashboard**: The existing household cashflow overview for one household (month-scoped charts and who-owes-whom), now the Households landing.
- **Household settings**: The dedicated management view for one household (members, splits, outgoing invites, leave, remove, create another household).
- **Household switcher**: A compact control on the dashboard, secondary to the cashflow overview, listing the user’s current households (including the one they are viewing, marked as current) when they have more than one.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of acceptance runs with at least one membership, choosing Households from the main nav opens a household **dashboard** (not the old combined list/settings landing as the first screen).
- **SC-002**: In 100% of runs with exactly one household, no household switcher is shown; in 100% of runs with two or more, the user can switch and the newly chosen household is the one Households opens next, including on a later visit.
- **SC-003**: In UI review, users can open household settings from the dashboard and complete a management task (e.g. view members) in under 30 seconds without the dashboard being replaced by the settings form.
- **SC-004**: In 100% of runs with no memberships, Households shows an empty state where the user can create a household or handle a pending invite in under 1 minute.
- **SC-005**: In 100% of acceptance checks, a non-member cannot open another household’s dashboard or settings, and the switcher never lists a household the user does not belong to.
- **SC-006**: In 100% of compared fixtures, household dashboard totals, who-owes-whom, and split/settle behavior still match the rules already specified for those features (this navigation change does not alter amounts).
- **SC-007**: In 100% of **leave** (self-exit) runs from that household’s settings, the user is not left on that household’s settings or dashboard; they see the Households landing (another dashboard or empty state) immediately, not the personal Dashboard.
- **SC-008**: In 100% of runs where the user **removes another member** from that household’s settings, they remain on that household’s settings (they are not sent to the Households landing or the personal Dashboard).

## Assumptions

- “Primary household” is **last used by this user**, remembered **across visits** on this account, not a household-wide setting other members vote on. Last-used updates on dashboard, settings, and settle views for that household, and on successful create or accept-invite; not on merely listing it in the switcher. Fallback among remaining memberships is stable (for example, a consistent ordering by household identity) so two visits without a switch show the same household.
- Create household stays on **settings + empty state**, not a third dedicated create page (fewer places to learn; empty state covers the zero-household case). After a successful create or accept-invite, the user is taken to that household’s dashboard immediately.
- The main nav still has exactly the same two primary items: **Dashboard** (personal) and **Households** (primary household dashboard). Labels stay “Dashboard” and “Households”.
- Phone vs wide layout rules from the mobile navigation feature still apply; this feature does not add a third primary nav item.
- Month on the household dashboard stays UTC `YYYY-MM` as today; switching households in one visit **keeps** the selected month when one is already chosen.
- Members, default split, invites, leave, remove, and create-household **rules and math** are unchanged; only where they appear in the UI changes. **Leave** means the signed-in user exits the household; **remove** means they take another member off the roster (008). After leave, they go to the Households landing immediately. After remove of another member, they stay on settings. Third-party remove is enforced on the next request (fail closed); live kick is out of scope.
- Personal settings (profile menu) stay account-level; they are not merged into household settings.
- Pending incoming invites remain in-app as today (no new notification channel). They appear on the empty state and as a dashboard notice; not on another household’s settings.
- Deep links to a specific household dashboard still work for members; Households nav is the default entry.
- No change to OIDC login, personal dashboard content, or settlement posting.
