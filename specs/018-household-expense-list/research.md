# Research: Household Expense and Income List

## Decision: New household read, not `GET /transactions`

**Decision**: Add `GET /api/v1/households/{householdId}/dashboard/transactions?yearMonth=YYYY-MM`. Authorize with `requireHouseholdMember` in the route and `getHouseholdForMember` in the service, matching household cashflow. Do not extend `GET /api/v1/transactions`, which is scoped to the caller’s own `userId`.

**Rationale**: The personal list is owner-only. The household list must include every member’s household incomes and expenses and must refuse non-members. A separate route keeps that boundary obvious and leaves the personal endpoint unchanged.

**Alternatives considered**:
- Query `householdId` on `GET /transactions`: one route would mean two scopes and could leak another member’s personal rows if the filter is wrong.
- Server-render the list only inside the page, with no API: the rest of the household dashboard is client-fetched, and integration tests already hit household dashboard routes for authz.

## Decision: Same rows as household cashflow

**Decision**: One where-clause, used by `getHouseholdCashflowOverview` and `listHouseholdTransactions`:

- `householdId` equals the path id
- `voidedAt` is null
- `effectiveAt` in the UTC month from `utcMonthRange`
- `type` in `income`, `expense`

Order the list by `effectiveAt` descending, then `createdAt` descending (same as `listTransactions`). Do not filter on the owner’s current membership. Return every matching row (no `take` limit).

**Rationale**: Spec FR-002, FR-006–FR-008, FR-011, FR-012, and CR-002. Household charts already ignore transfers and settlement ledger rows. Sharing the filter is what makes the listed sums equal the dashboard totals. Historical rows of someone who later left still match `householdId`, which is what current members must see.

**Alternatives considered**:
- Sum the list in the client and trust a second, hand-copied filter: the two queries can drift.
- Include settlement entries because the personal list shows them: rejected by the spec; they are personal ledger rows, not household incomes/expenses.
- Hide rows whose owner has left: the month total would no longer match the charts.

## Decision: Reuse `TransactionList` with a household variant

**Decision**: Add `variant: "personal" | "household"` (default `personal`) and `viewerUserId`. Household variant:

- Omit the “Shared” badge (every row is already this household).
- Show “Recorded for you” only when `createdViaProxy` and `userId === viewerUserId`.
- Keep the owner line, “recorded by …”, and “updated by …” rules from the personal list.
- Keep Edit on income and expense rows. There is no new permission flag in the payload.

The household page passes the signed-in user id into `HouseholdDashboardView`.

**Rationale**: Spec FR-004, FR-005, and the assumption that the shared marker is redundant here. “Recorded for you” is true on the personal list because that list is only the viewer’s rows. On a multi-member list it would be wrong for everyone except the owner.

**Alternatives considered**:
- A second list component: duplicates row layout and edit wiring.
- Always show “Recorded for you” whenever `createdViaProxy` is set: mislabels another member’s proxy expense.

## Decision: Existing edit/void endpoints and gate

**Decision**: Do not add household mutate routes. Edit and void keep `PATCH`/`DELETE /api/v1/transactions/{id}` and `assertCanSharedListMutate`. Today that allows the owner, and an active co-member when the owner is still an active member of the transaction’s household (household-tagged income or expense). If the owner has left, the co-member gate fails closed unless the existing proxy rule still applies. This feature does not change that function.

**Rationale**: Spec FR-013 and FR-014. Spec 007 already requires the edit action wherever an authorized household expense row is shown. The list only has to offer the button the personal list already offers; the server remains the authority.

**Alternatives considered**:
- Hide Edit unless a new `canEdit` boolean is computed per row: extra policy surface for behavior the API already enforces.
- Allow edits of a former member’s rows: widens today’s gate.

## Decision: Refetch the household dashboard after a successful edit or void

**Decision**: `TransactionList` accepts an optional `onMutated` callback, invoked after a successful save or void next to the existing `router.refresh()`. `HouseholdDashboardView` includes the transaction request in its current `Promise.all` and bumps a reload counter from `onMutated`, which refetches cashflow, trends, category trends, who-owes-whom, and the list together.

**Rationale**: The personal list is server-rendered, so `router.refresh()` reloads it. Household panels are client state and would keep stale amounts after an edit. CR-002 requires the list and the household income/expense totals to match, including after a change made on this page.

**Alternatives considered**:
- Rely on `router.refresh()` alone: does not reset the client fetch state.
- Optimistic local patch of one row: easy to miss chart totals and who-owes-whom.

## Decision: Place the list last; follow existing loading and errors

**Decision**: Render the list inside `HouseholdDashboardView` after `WhoOwesWhomPanel`, under the heading “Transactions”. While that request is in flight, show a short loading line (same pattern as the other panels). On failure, the view’s existing single error message covers the list too. Empty month uses the personal list’s empty sentence (“No transactions this month yet.”). Update `dashboard-layout.test.ts`: who-owes-whom stays above the list; account balances stay off the household view.

**Rationale**: Spec FR-001 and FR-010. The household page already has the month control, so the list does not add one. Putting the list in the client view keeps it under who-owes-whom in the DOM, not merely after the component in the page file.

**Alternatives considered**:
- Insert the list between the category chart and who-owes-whom: moves who-owes-whom away from the diagram stack.
- A second month control on the list: rejected by the spec assumptions.
