# Feature Specification: Personal Sankey Settlements

**Feature Branch**: `009-sankey-settlements`

**Created**: 2026-08-14

**Status**: Draft

**Input**: User description: "please include the settlements in the personal sankeys, so that users can see the settlements in the overview."

## Clarifications

### Session 2026-08-14

- Q: After a household settlement is marked stale (underlying expenses changed, not yet re-settled), should those still-posted personal settlement rows appear on the Sankey? → A: Yes — include non-voided settlement rows even when the household settlement is marked stale; omit only when voided or replaced
- Q: If the user settles more than one household in the same month, how should those amounts appear? → A: Split by household — a received and/or paid node per household (inflows and outflows still not netted)
- Q: Should settlements appear only on the personal Sankey, or on other personal money visualizations too? → A: Every personal money visualization — settlements are a real move of money (received = income from a person; paid = expense to a person). Household Sankey and household bars stay household incomes/expenses only.
- Q: If the user paid a 100 household expense (50/50) and then receives 50 at settlement, what should the personal overview show? → A: Keep the full household payment (100 grocery) and add settlement received/paid as extra income/expense; do not replace the payment with only the user’s share
- Q: On personal income vs expense bars, should settlements only change the two monthly totals, or get extra household bar segments? → A: Keep two bars per month; fold settlement received into income and settlement paid into expense (no extra series per household)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See Household Settlements on the Personal Overview (Priority: P1)

A signed-in user opens their personal cashflow overview for a month in which household settlement entries exist on their personal ledger. They can **see those settlements in the Sankey**, not only in the transaction list. A settlement is a **real move of money**: received amounts are personal **income** (from a person, not an employer) and paid amounts are personal **expense** (to a person, not a business). On the Sankey, received appears as a left-side income source and paid as a right-side expense destination. Each household that has settlement activity for the user gets its own received and/or paid node, labeled with that household’s name so the flows are not mixed into ordinary employer/merchant categories.

**Why this priority**: Settlement already posts to the personal ledger and changes account balances, but the monthly overview currently hides it. Users cannot judge the month’s cashflow story—including reimbursements they received or amounts they still sent to housemates—from the diagram they use as the home view.

**Independent Test**: For a month with known personal incomes/expenses plus settlement inflow from household A and settlement outflow to household B of known amounts, open the personal Sankey; confirm a received node labeled for A and a paid node labeled for B with those exact amounts, both labels fully visible (not cut off), and that a month with no settlement entries looks as it does today.

**Acceptance Scenarios**:

1. **Given** a personal month that includes a non-voided settlement inflow from a household, **When** the user views the personal cashflow Sankey, **Then** a left-side source labeled as settlements received for that household shows that exact amount and flows into the middle cashflow node.
2. **Given** a personal month that includes a non-voided settlement outflow to a household, **When** the user views the personal cashflow Sankey, **Then** a right-side destination labeled as settlements paid for that household shows that exact amount flowing out of the middle cashflow node.
3. **Given** a month with both settlement inflows and outflows (same or different households), **When** viewing the personal Sankey, **Then** received nodes appear on the left and paid nodes on the right; inflows and outflows are **not** netted into a single node (including not netted within one household).
4. **Given** several settlement inflows (or outflows) for the **same** household in the same month, **When** viewing the personal Sankey, **Then** those amounts are combined into that household’s received (or paid) node, equal to the sum of those ledger entries.
5. **Given** settlement activity for two households in the same month, **When** viewing the personal Sankey, **Then** each household has its own received and/or paid node, labeled so the two households can be told apart.
6. **Given** a month with incomes and expenses but **no** settlement entries, **When** viewing the personal Sankey, **Then** the diagram is unchanged from today’s income / expense / leftover-or-shortfall layout (no empty settlement nodes).
7. **Given** a month whose only money movement is settlement (no ordinary income or expense), **When** viewing the personal Sankey, **Then** the diagram still renders with the settlement node(s) rather than an empty state.
8. **Given** a household month whose settlement is marked stale but the user’s settlement rows are not voided, **When** viewing the personal Sankey, **Then** those settlement amounts still appear and still affect leftover/shortfall, matching the personal ledger.
9. **Given** the user paid a 100 household expense (their ledger shows the full 100) and later receives 50 as settlement, **When** viewing personal money visualizations for that month, **Then** the 100 expense remains and 50 settlement income is added (leftover/shortfall uses both); the grocery is not rewritten to 50.
10. **Given** a settlement node whose label includes a household name (received on the left and/or paid on the right), **When** viewing the personal Sankey, **Then** the **entire** label is visible on that side — not cut off by the chart edge — even when the household name is long; ordinary category labels on both sides remain fully visible as well.

---

### User Story 2 - Overview Totals Still Add Up After Settlements (Priority: P1)

Including settlements does not break the Sankey’s cashflow story. Leftover and shortfall continue to follow the existing left-shortfall / right-leftover rule, but they are computed from **incomes plus settlement received** versus **expenses plus settlement paid**. The middle cashflow total equals the sum of left-side sources and equals the sum of right-side destinations.

**Why this priority**: A visible settlement that does not participate in leftover/shortfall would make the overview internally inconsistent; users trust the diagram to reconcile.

**Independent Test**: Seed a month with known income, expense, settlement-received, and settlement-paid amounts; independently compute leftover or shortfall from those four totals; confirm the Sankey’s leftover/shortfall node, middle cashflow, and side totals match exactly.

**Acceptance Scenarios**:

1. **Given** a month where (incomes + settlement received) exceed (expenses + settlement paid), **When** viewing the personal Sankey, **Then** leftover appears on the **right** and equals that exact difference; no shortfall node appears.
2. **Given** a month where (expenses + settlement paid) exceed (incomes + settlement received), **When** viewing the personal Sankey, **Then** shortfall appears on the **left** and equals that exact difference; no leftover node appears.
3. **Given** a month where the two sides are equal, **When** viewing the personal Sankey, **Then** neither leftover nor shortfall appears.
4. **Given** any non-empty personal month, **When** comparing Sankey amounts, **Then** the middle cashflow amount equals the sum of all left-side sources and equals the sum of all right-side destinations.
5. **Given** leftover or shortfall shown next to the personal Sankey, **When** comparing it to the diagram, **Then** that figure equals the same leftover/shortfall used in the Sankey (CR-004).

---

### User Story 3 - Settlements Count in Every Personal Money View (Priority: P1)

Wherever the personal dashboard shows income, expense, leftover, or cashflow for a month (Sankey, leftover/shortfall figure, multi-month income vs expense bars, and any similar personal money chart), settlement received is included in **income** and settlement paid is included in **expense**. Account balances and the transaction list already reflect these moves; this story makes the charts match that reality. Household dashboard charts are unchanged.

**Why this priority**: A Sankey that includes settlements while bars still ignore them would tell two different stories about the same month.

**Independent Test**: Seed a month with known ordinary income, ordinary expense, settlement received, and settlement paid; confirm personal income vs expense bars for that month equal (ordinary income + received) and (ordinary expense + paid), leftover/shortfall matches CR-004, and the household dashboard bars for a household that month still exclude those personal settlement rows.

**Acceptance Scenarios**:

1. **Given** a personal month with settlement received and/or paid, **When** the user views the personal multi-month income vs expense bars, **Then** that month still has exactly two bars (income and expense); the income bar includes settlement received and the expense bar includes settlement paid (exact sums). No extra bar or stacked segment per household.
2. **Given** the same fixtures, **When** comparing personal leftover/shortfall (on or beside the Sankey) to the bars, **Then** leftover/shortfall equals personal income total − personal expense total, with those totals defined as in CR-004.
3. **Given** a month with no settlement entries, **When** viewing personal bars, **Then** income and expense totals match ordinary income and expense only (unchanged).
4. **Given** household dashboard charts for the same month, **When** a member views them, **Then** those charts still show household incomes and expenses only and do **not** add personal settlement ledger rows.

---

### Edge Cases

- Voided or replaced settlement entries (after re-settle) MUST NOT appear and MUST NOT affect leftover or shortfall.
- A stale household settlement (expenses changed, not yet re-settled) MUST still appear on personal money visualizations for as long as the user’s settlement rows remain non-voided.
- Settlement entries dated in another UTC month MUST NOT appear in this month’s overview.
- A user who is only the inflow side (or only the outflow side) of pairwise settlement for a household sees only that household’s corresponding node.
- Two households in one month produce separate nodes; a household with both received and paid amounts produces two nodes for that household, not a net.
- Very small settlement amounts still appear with exact minor-unit values (no silent drop).
- Own-account transfers remain excluded from personal income/expense visualizations (Sankey, leftover, bars).
- Household cashflow Sankey and household multi-month bars are unchanged: they continue to show household incomes/expenses only, not personal settlement ledger entries.
- Empty month with no incomes, expenses, or settlements still shows the existing empty state.
- Personal account balances already include settlement inflows/outflows; this feature does not change balance rules.
- A household expense the user paid continues to appear at its **full paid amount** on personal charts. Settlement received or paid is **added**; it MUST NOT replace, reduce, or hide that payment.
- Long household names on settlement nodes (and long ordinary category names) MUST still show in full on the left and the right; the chart may grow or scroll horizontally, but MUST NOT clip or truncate those labels.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The personal cashflow Sankey MUST include the signed-in user’s non-voided personal settlement ledger entries for the selected UTC month, including when the related household settlement is marked stale.
- **FR-002**: Settlement **inflows** (money the user received from household settlement) MUST appear as a distinct left-side source into cashflow per household, labeled so the user can tell they are settlements received **and which household** they belong to.
- **FR-003**: Settlement **outflows** (money the user paid toward household settlement) MUST appear as a distinct right-side destination from cashflow per household, labeled so the user can tell they are settlements paid **and which household** they belong to.
- **FR-004**: Multiple inflows for the **same household** in the same month MUST be combined into that household’s settlements-received amount; multiple outflows for the same household MUST be combined into that household’s settlements-paid amount. Different households MUST have separate nodes. Inflows and outflows MUST NOT be netted together, including within one household.
- **FR-005**: A settlement node MUST appear only when that household’s combined received (or paid) amount for the month is greater than zero. Months with no settlement entries MUST NOT show empty settlement nodes. Households with only received (or only paid) MUST NOT show a zero node on the other side.
- **FR-006**: Ordinary employer/merchant income and expense category nodes MUST remain on the left and right respectively. Settlement amounts MUST NOT be mixed into those ordinary category totals; they appear as their own per-household income (received) or expense (paid) nodes.
- **FR-007**: Leftover (right) and shortfall (left) on the personal Sankey, and any leftover/shortfall figure shown with it, MUST follow the existing layout rule using the expanded totals in CR-001–CR-004.
- **FR-008**: Own-account transfers MUST remain excluded from personal Sankey, leftover/shortfall, and personal income vs expense bars.
- **FR-009**: Household dashboard visualizations (Sankey, leftover/shortfall, multi-month bars) MUST NOT start including personal settlement ledger entries as part of this feature.
- **FR-010**: Voided settlement entries MUST be omitted from all personal money visualizations and from leftover/shortfall. Stale-but-not-voided entries MUST NOT be omitted.
- **FR-011**: Every personal visualization of monthly income, expense, leftover, or cashflow MUST treat non-voided settlement received as personal income and non-voided settlement paid as personal expense (a real money move from person to person). The concrete surfaces in this feature are the personal Sankey and leftover figure (FR-001–FR-007) and the personal two-bar trends (FR-012).
- **FR-012**: Personal multi-month income vs expense bars MUST remain two bars per month (income total and expense total). Settlement received MUST be included in that month’s income total and settlement paid in that month’s expense total. The chart MUST NOT add extra bars or stacked segments per household.
- **FR-013**: Personal visualizations MUST keep ordinary incomes and expenses (including the full amount of a household payment the user made) unchanged. Settlement received and paid MUST be **additional** income and expense; they MUST NOT replace a household payment with only the user’s split share.
- **FR-014**: Personal Sankey node labels on **both** the left and the right MUST remain fully visible (same standing rule as the dashboard Sankey: no clipping or truncation at either edge). This includes settlement labels that name the household. When those labels are longer than the usual side space, the chart MUST add side space or grow horizontally so the full text still fits. Horizontal scrolling is allowed; shortening the label to fit a fixed width is not.

### Security Requirements

- **SR-001**: Personal money visualizations, including settlement amounts on the Sankey, leftover/shortfall, and income vs expense bars, MUST be visible only to the owning signed-in user. Another user MUST NOT see this user’s settlement inflows, outflows, or resulting leftover/shortfall.
- **SR-002**: The overview MUST include only settlement ledger entries that belong to the signed-in user (their side of pairwise settlement). Counterparty amounts that are not on this user’s ledger MUST NOT appear.

### Calculation Requirements

- **CR-001**: Each household’s settlements-received amount MUST equal the exact sum of the user’s non-voided settlement inflow amounts for that household in that UTC month (integer minor units). The month’s total settlements received is the sum of those household amounts.
- **CR-002**: Each household’s settlements-paid amount MUST equal the exact sum of the user’s non-voided settlement outflow amounts for that household in that UTC month (integer minor units). The month’s total settlements paid is the sum of those household amounts.
- **CR-003**: Personal income total for a month MUST equal ordinary income + settlements received. Personal expense total MUST equal ordinary expense + settlements paid. Left-side Sankey total MUST equal personal income total + shortfall (if any). Right-side Sankey total MUST equal personal expense total + leftover (if any). The two side totals MUST be equal (middle cashflow).
- **CR-004**: Leftover MUST equal personal income total − personal expense total when that difference is positive. Shortfall MUST equal the opposite difference when negative. When the difference is zero, leftover and shortfall MUST both be zero (neither node shown). The same leftover/shortfall MUST be used on the Sankey and on any leftover figure shown with it.
- **CR-005**: Floating-point types MUST NOT be used for these money amounts or reconciliations.
- **CR-006**: Each month’s personal income vs expense bars MUST use the same personal income total and personal expense total as CR-003 for that UTC month.

### Key Entities

- **Personal Cashflow Overview**: Month-scoped personal incomes (ordinary categories plus settlement received per household), expenses (ordinary categories plus settlement paid per household), leftover or shortfall; powers the personal Sankey, leftover figure, and personal income vs expense bars.
- **Settlement Ledger Entry**: A personal record created by household month-end settlement for one side of a pairwise obligation; either an inflow (received — personal income from a person) or an outflow (paid — personal expense to a person) for this user, with amount, currency, effective date, owner, and the household it belongs to.
- **Leftover / Shortfall**: The exact residual after comparing personal income total with personal expense total for the month (including settlements); leftover is a right-side destination, shortfall a left-side source.
- **Expense**: Ordinary personal expenses keep amount, currency, effective date, owner, and merchant/category. Settlement paid is also a personal expense (to a person) but is shown as its own per-household node, not mixed into a merchant category.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of fixtures that include settlement inflows or outflows, those amounts are visible on the personal Sankey as distinct per-household settlement nodes (not folded into income/expense categories).
- **SC-002**: In 100% of fixtures with settlement activity, each settlement node’s label names the household and the direction (received vs paid) so those two facts are distinguishable without opening the transaction list. Manual UI smoke (quickstart) checks that this is obvious at a glance.
- **SC-003**: In 100% of tested months, settlements received, settlements paid, leftover/shortfall, middle cashflow, and personal income vs expense bar totals match independent summation of the user’s non-voided ledger entries for that month (CR-001–CR-006).
- **SC-004**: In 100% of months with no settlement entries, personal Sankey and bars match the pre-feature income / expense / leftover-or-shortfall behavior.
- **SC-005**: In 100% of acceptance checks, another user cannot read this user’s personal Sankey, leftover, or bar settlement amounts.
- **SC-006**: Household cashflow and household bar overviews in acceptance checks remain free of personal settlement ledger nodes.
- **SC-007**: In 100% of fixtures, personal leftover/shortfall shown with the Sankey equals personal income total − personal expense total after settlements are included (CR-004).
- **SC-008**: In 100% of fixtures where the user paid a household expense and later received a settlement reimbursement, the personal overview still shows the full payment plus the settlement income (not the split share alone).
- **SC-009**: In UI review of months with settlement labels or other long node names, 100% of left-side and right-side Sankey labels are fully readable (the entire string is visible; no clipping at either edge).

## Assumptions

- This feature changes **personal** money visualizations (Sankey, leftover/shortfall figure, multi-month income vs expense bars). Household Sankey, household leftover, and household bars stay household incomes/expenses only. Personal bars stay two series (income vs expense); per-household settlement detail is Sankey-only.
- Settlement received is personal income from a person; settlement paid is personal expense to a person. They remain visually distinct from ordinary employer/merchant categories (per-household nodes) but they **do** count in personal income and expense totals. Ordinary household payments the user made stay at full amount; settlement is added on top (example: 100 grocery paid + 50 settlement received, not 50 grocery).
- Settlement inflows and outflows are shown **gross** (separate received and paid nodes when both exist, including within one household), not as a single net settlement figure.
- Multiple households’ settlements in the same month are **split by household**. Per-person (counterparty) breakdown stays in the transaction list and who-owes-whom views.
- UTC calendar months remain the period boundary (same as dashboard and settlement).
- Direction (received vs paid) follows the existing personal-ledger meaning: the user is the recipient or the payer of that pairwise settlement entry.
- Re-settle that voids prior settlement entries removes them from the overview automatically because only non-voided entries count. Stale status alone does not hide them.
- No new user-facing setting is required; inclusion is always on for personal money visualizations.
- Label wording may be localized later; v1 uses clear English that names the household and the direction (received vs paid). Those full labels MUST remain unclipped (FR-014); naming the household does not relax the dashboard Sankey’s left/right readability rule.
- Existing shortfall-left / leftover-right rules from the Sankey shortfall feature still apply, with totals expanded as in CR-004.
