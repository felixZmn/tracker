# Research: Household Settle View UX

## Decision: Compose existing who-owes-whom + settlement reads (no new endpoint)

**Decision**: Settle household loads `GET /households/{id}/dashboard/who-owes-whom?yearMonth=` and, when status is `active` or `stale`, `GET /households/{id}/settlements/{yearMonth}`. First settle and re-settle stay `POST /households/{id}/settlements` with `{ yearMonth }`. Treat GET settlement `not_found` as “not settled yet”.

**Rationale**: FR-010 forbids a second formula. Who-owes-whom already returns live obligations plus `live` | `active` | `stale`. Recorded transfers already exist on GET settlement. A combined DTO would duplicate authorization and money paths (constitution V).

**Alternatives considered**:
- New `GET .../settle-view` aggregator: extra route and serializer for no new data.
- Keep Load + Settle as today: rejected by FR-003 / SC-001.

## Decision: Map wire status to plain-language UI status and primary action

**Decision**:

| Who-owes / settlement status | UI status | Primary action |
|------------------------------|-----------|----------------|
| `live` (no active/stale settlement) | Not settled yet | **Settle** |
| `active` | Settled | none |
| `stale` | Out of date | **Re-settle** (confirm first) |

Do not show tokens `live`, `active`, or `stale` on **Settle household**. Household dashboard who-owes-whom may keep Live/Active/Stale badges.

**Rationale**: Clarification: Re-settle only when out of date. Who-owes-whom already uses this three-state model on the household dashboard.

**Alternatives considered**:
- Re-settle whenever a settlement exists: rejected in clarify.
- Always show “Settle / re-settle”: current panel; rejected as unintuitive.

## Decision: Reuse dashboard `MonthSwitcher` and `?month=`

**Decision**: Settle page parses `searchParams.month` with `YearMonthSchema` (default current UTC month), renders `MonthSwitcher` with `basePath=/households/{householdId}/settle`, and passes `yearMonth` into `SettlementPanel`. Household dashboard “Settle month” becomes `/households/{id}/settle?month={yearMonth}`.

**Rationale**: FR-003 / FR-011. `MonthSwitcher` already writes `?month=` the same way as personal and household dashboards.

**Alternatives considered**:
- Client-only month state: would ignore dashboard month and fail FR-003.
- Raw `YYYY-MM` text field: current panel; rejected.

## Decision: “You” is a display substitution on the full list

**Decision**: Pure helper `obligationLine({ viewerUserId, fromUserId, toUserId, memberLabels })`: if viewer is from → `You owe {to}`; if viewer is to → `{from} owes you`; else `{from} owes {to}`. Amounts unchanged. Full list always shown (not filtered to the viewer). `viewerUserId` is passed from the settle **page** (`requireUser().id`) into `SettlementPanel` — not fetched in the client.

**Rationale**: Clarification A. CR-002 requires the same people and amounts as dashboard who-owes-whom.

**Alternatives considered**:
- Names only: less intuitive on a page whose action is “you settle”.
- Viewer-only rows: would hide other members’ debts (rejected).

## Decision: Distinguishable name fallback (do not use bare “Member” for everyone)

**Decision**: Prefer existing `memberLabels` (display name, else email from `householdMemberLabel`). If the label is missing or two rows would both read as the generic `Member`, append a short stable suffix from the user id (e.g. last 4 characters) so two unnamed people are not identical.

**Rationale**: Spec edge case: fallback must be distinguishable. Today’s panel uses `"Member"` for every missing label.

**Alternatives considered**:
- Show raw user ids: hostile and leaks identifiers unnecessarily.
- Leave `householdMemberLabel` returning `"Member"` globally: would still collide on Settle.

## Decision: In-page Re-settle confirmation lists live obligations

**Decision**: Re-settle opens an in-page confirm (same card, not `window.confirm`). Body lists the **live** who-owes-whom rows (with You-copy) and states that confirming replaces the previous recorded payments. Cancel leaves GET settlement data unchanged and does not POST. After confirm, POST the same as first-time Settle.

**Rationale**: Clarification: confirmation shows what will be recorded. `window.confirm` cannot list amounts. Spec forbids a new global toast system.

**Alternatives considered**:
- Confirm the old recorded list: misleading (POST uses live formula).
- No confirm: accidental re-settle rewrites ledger legs.

## Decision: Do not change `settleHouseholdMonth` validation

**Decision**: Keep existing POST behavior, including rejection when there is nothing to settle (no household income/expense in the month). Show that as a plain-language error and restore the button. Months that have activity but net to zero still settle if the service already allows it.

**Rationale**: FR-010 / FR-008. Spec empty-state: success with no transfers only when the existing action **accepts** a net-zero month. Changing “nothing to settle” into a fake success would be a ledger-policy change.

**Alternatives considered**:
- Allow POST on empty months to persist an empty active settlement: out of scope; would need new math/integrity tests.

## Decision: Membership gate on the settle page; in-flight state keyed by month

**Decision**: Settle page uses the same membership check as the household dashboard (`notFound` for non-members) and passes `viewerUserId` into the panel. While POST is in flight, `canStartSettleAttempt(inFlight)` is false (SC-005); show busy copy; remember `settlingYearMonth` so a month change cannot attach success/error to a different month (FR-009). `sanitizeSettleError` maps unknown failures to “Could not settle this month” and never forwards other users’ emails, credentials, or other-household payloads (SR-003).

**Rationale**: SR-001/SR-002. Today’s settle page does not check membership in the RSC (only the APIs do).

**Alternatives considered**:
- Client-only 403 handling: page would still flash for non-members.
