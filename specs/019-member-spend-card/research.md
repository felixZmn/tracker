# Research: Spend by Member

## Decision: Dedicated household read, not a client sum of the transaction list

**Decision**: Add `GET /api/v1/households/{householdId}/dashboard/spend-by-member?yearMonth=YYYY-MM`. Authorize with `requireHouseholdMember` on the route and `getHouseholdForMember` in the service, matching household cashflow and the household transaction list. Return one line per included person plus `totalMinor`. The client renders that payload and does not add the lines itself.

**Rationale**: Current members with no expenses must still appear at zero, and former members must appear only when they have a non-zero included total. The transaction list has neither the active roster nor a person total. Summing it in the browser would also be a second money path. A member-gated read keeps personal-only rows off the response and gives both members the same ordered payload.

**Alternatives considered**:
- Sum `dashboard/transactions` in `HouseholdDashboardView`: misses zero-spend current members, and JavaScript addition can drift from the household expense total.
- Extend `GET /transactions`: that route is the caller’s own ledger.
- Add the lines to who-owes-whom: that payload is split obligations, which this card must not use.

## Decision: Expense half of the household month ledger

**Decision**: Select non-voided `type = expense` rows for the household whose `effectiveAt` falls in `utcMonthRange(yearMonth)`. Implement that as `householdMonthLedgerWhere` with `type` overridden to `"expense"`, so the filter is the expense half of the clause `getHouseholdCashflowOverview` already sums. Group by `Transaction.userId` (the person the spending belongs to, including a proxy expense). Sum `amountMinor` with `bigint`. Do not read `createdByUserId`, `splitOverride`, or settlement rows.

`totalMinor` is the sum of the included lines and must equal `getHouseholdCashflowOverview(...).expenseTotalMinor` for the same household and month.

**Rationale**: Spec FR-004, FR-005, FR-010–FR-014, and CR-001–CR-003. Cashflow already ignores income for its expense total and ignores transfers and settlement rows because their type is not `expense`. Overriding `type` on the shared where-clause keeps those exclusions in one place. `userId` is the owner/payer; the recorder is a different column.

**Alternatives considered**:
- SQL `groupBy` sum: Prisma’s aggregate return type is a second arithmetic path and is unnecessary for one household month.
- Include income as negative spend: rejected by the spec.
- Credit the recorder: rejected. A proxy expense belongs to `userId`.
- Divide by the effective split: rejected. Who-owes-whom already does that.

## Decision: Active roster plus non-zero former payers

**Decision**: Start from `HouseholdMembership` rows with `status: "active"`. Every one of those users is a line, using `0` when they have no included expenses. Add a user who is not active only when their included sum is not `0n`. Do not query pending invites. Load `displayName` and `email` for active members and for those extra payers, and set `label` with `householdMemberLabel`.

**Rationale**: Spec FR-007–FR-009. Pending invitees are not members and cannot own a household expense. A former member with only a zero sum (no remaining included expenses, or amounts that cancel to zero) must not appear. Created expenses use `PositiveMoneyMinorSchema`, so a normal former payer’s sum is positive; the `!== 0n` rule still covers a stored zero.

**Alternatives considered**:
- List only people with a positive total: hides current members who spent nothing.
- List every historical member: shows people with no spending in the month.
- Show pending invitees at zero: they are not members.

## Decision: Sort on the server

**Decision**: Order lines by `amountMinor` descending, then `label` with `localeCompare`, then raw email (empty string when missing), then `userId`. The response array is that order. The card renders it in order and does not sort again. Duplicate display names stay as the roster shows them (`householdMemberLabel` prefers display name and does not append email). Email only breaks ties.

**Rationale**: Spec FR-016 and SC-006. Sorting in the client could disagree with the server. `userId` is the last key so two people with the same label and no email still have a stable order; it is not displayed.

**Alternatives considered**:
- Roster join order (`joinedAt`): does not put the highest spender first.
- Append email whenever display names collide: the roster does not do that, and the spec uses email as an ordering tie-break.

## Decision: Card on the existing household dashboard fetch

**Decision**: Add `SpendByMemberCard` and render it in `HouseholdDashboardView` after `CategoryExpenseBars` and before `WhoOwesWhomPanel`. Fetch it inside the existing `Promise.all`. Set its state to `null` at the start of that effect, next to `setTransactions(null)`, so the previous household or month does not stay on screen. Heading copy is “Spent by member”. Amounts use `formatMoneyDisplay` on the API strings. There is no second month control and no list of individual expenses. `onMutated` already bumps `reloadToken`, so an edit or void from the transaction list refetches this card with the other panels.

**Rationale**: Spec FR-001, FR-015, FR-018, FR-019, and FR-021. The dashboard is already client-fetched. Clearing only this card’s state matches the transaction list and satisfies the “no leftover amounts” rule without clearing charts the spec does not mention.

**Alternatives considered**:
- Place the card after who-owes-whom: puts spending attribution below settlement and farther from the expense charts.
- Derive the card only after the transaction request returns: couples the card to list loading and skips the zero-member rule if the list is empty.
- A new month picker on the card: the page already has one.

## Decision: No schema change

**Decision**: No Prisma migration and no new model. Read `Transaction`, `HouseholdMembership`, `Household.currency`, and `User` name fields that already exist. Index `@@index([householdId, effectiveAt])` covers the month query.

**Rationale**: The card is a summary of expenses the household dashboard already stores. Membership status `active` / `left` already distinguishes current and former members.

**Alternatives considered**:
- A stored monthly rollup table: extra writes on every expense change, and a second source that can disagree with cashflow.
