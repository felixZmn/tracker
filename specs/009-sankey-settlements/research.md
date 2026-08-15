# Research: Personal Sankey Settlements

## Decision: Fold settlements into existing personal cashflow/trend DTOs

**Decision**: Keep `CashflowOverview` and `TrendOverview` shapes unchanged. Personal aggregation includes non-voided `type=settlement` rows: received amounts join `incomes[]` / `incomeTotalMinor`; paid amounts join `expenses[]` / `expenseTotalMinor`. `leftoverMinor` stays signed `incomeTotal − expenseTotal`. Household cashflow and household trends keep `type ∈ {income, expense}` only.

**Rationale**: `CashflowSankey` and `IncomeExpenseBars` already render those fields. No new node kinds, no extra bar series, leftover/shortfall layout from 003 still applies. Matches FR-011, FR-012, and constitution simplicity.

**Alternatives considered**:
- New DTO fields (`settlementsReceived[]`, `settlementsPaid[]`): rejected — requires layout and UI changes for the same Sankey columns.
- Net one settlement node per household: rejected by spec (gross in and out, including within one household).

## Decision: Classify direction from SettlementTransfer, not category

**Decision**: A personal settlement row is **received** when `settlementTransfer.toUserId === userId`, **paid** when `settlementTransfer.fromUserId === userId` (same rule as account balances / 002 FR-021). Skip the row if the transfer is missing. Do not group settlements by their settlement income/expense category names.

**Rationale**: Pairwise legs already encode direction; category names are an implementation detail of posting and would collapse households together.

**Alternatives considered**:
- Use `category.kind`: fragile if categories are renamed or shared.
- Infer from amount sign: amounts are always positive minor units.

## Decision: Per-household labels on Sankey nodes only

**Decision**: Label format `Settlements received — {householdName}` and `Settlements paid — {householdName}`. Sum by `(householdId, direction)`. If `householdId` is null (household deleted, FK set null), use `Settlements received` / `Settlements paid` without a name. Personal bars stay two totals with no extra series.

**Rationale**: Spec requires household identity on the Sankey (SC-002) and two-bar trends (FR-012). Name comes from `Transaction.household` on the user’s own rows — no membership check required for labeling.

**Alternatives considered**:
- Per-counterparty labels: rejected by clarify (who-owes-whom stays the person breakdown).
- Stacked bar segments: rejected by clarify.
- Truncating or ellipsizing long household names to a fixed Sankey inset: rejected — FR-014 / dashboard FR-003 require the full label visible on both sides; grow side space or chart width instead.

## Decision: Additive to ordinary household payments

**Decision**: Do not alter income/expense category totals for household-tagged payments. A 100 grocery the user paid stays 100; a 50 settlement received is an extra income node. Query `type ∈ {income, expense, settlement}` and partition; never rewrite expense amounts.

**Rationale**: Spec FR-013 / SC-008. Ledger and balances already work this way.

**Alternatives considered**:
- Replace payment with split share after settle: rejected by clarify.
- Hide household payment once settled: rejected by clarify.

## Decision: Ignore settlement.status; honor voidedAt only

**Decision**: Include stale-but-active ledger rows. Exclude `voidedAt != null` (re-settle). Do not join `Settlement.status`.

**Rationale**: Spec: personal ledger is source of truth until rows are voided.

**Alternatives considered**:
- Hide when `status=stale`: would disagree with balances and the transaction list.

## Decision: No Prisma schema change; no household API change

**Decision**: Extend `getCashflowOverview` and `getPersonalTrends` queries/includes only. `getHouseholdCashflowOverview` and `getHouseholdTrends` stay income/expense. Extract a tiny pure classifier for unit tests; leftover identity stays one subtraction on the server.

**Rationale**: Smallest change that satisfies US1–US3. UI components need no feature flag if DTO semantics update.

**Alternatives considered**:
- Client-side mix-in of settlement txs: rejected — money math must stay on the server.
