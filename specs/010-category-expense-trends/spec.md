# Feature Specification: Category Expense Trends

**Feature Branch**: `010-category-expense-trends`

**Created**: 2026-08-15

**Status**: Draft

**Input**: User description: "also add another diagram to the dashboard that shows the expenses by categories over the last few months, similar to the income vs expenses diagram. the category should be selectable, month selection should be still for the whole page. also please reorder the diagrams: first the sankey, then the income vs expenses diagram, then the expenses by categories diagram. please also adjust the household view so that the dashboards look the same."

## Clarifications

### Session 2026-08-15

- Q: Where do personal account balances sit relative to the three cashflow diagrams? → A: Personal balances stay above the diagram stack (after the month control). Household who-owes-whom stays below it. Both pages use Sankey → income vs expenses → expenses by category as a contiguous block.
- Q: How should expenses-by-category bar heights be scaled relative to the income vs expenses chart? → A: Independent scale — bar heights use the max of the selected category across the window (same idea as income vs expenses using its own peak).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Expenses by Category Over Recent Months (Priority: P1)

A signed-in user opens the personal dashboard and sees a third cashflow diagram: **expenses for one category across the same recent-month window** as the income vs expenses chart. They choose which expense category to inspect. Each month in the window shows that category’s expense total, so they can see whether a category (for example groceries) is rising or falling. Bar heights for this diagram use **that category’s own peak** in the window, not the income vs expenses chart’s scale, so a smaller category still shows month-to-month change. Changing the category updates only this diagram; it does not change the page month, the Sankey, or the income vs expenses chart.

**Why this priority**: This is the new user-facing capability. Without it, the only category view is the Sankey’s single selected month.

**Independent Test**: Seed known expenses in two categories across several months; open the personal dashboard; confirm the new chart is present; select each category and verify monthly bars match independent sums for that category; confirm horizontal money guides on this chart’s scale with no full-height caption and no vertical month lines.

**Acceptance Scenarios**:

1. **Given** a personal dashboard with expense activity in the recent-month window, **When** the user views the dashboard, **Then** they see an expenses-by-category chart covering the same consecutive UTC months as the income vs expenses chart (default: last 6 months ending at the page’s selected month).
2. **Given** expenses in more than one category in that window, **When** the user opens the category selector, **Then** they can choose among those expense categories (including Uncategorized when uncategorized expenses exist in the window).
3. **Given** a category is selected, **When** viewing the chart, **Then** each displayed month shows one bar whose value is that category’s expense total for that month (zero when there was no spend in that category).
4. **Given** known fixtures, **When** comparing a month’s bar to an independent sum of that category’s expenses in that UTC month, **Then** the amounts match exactly.
5. **Given** the user selects a different category, **When** the chart updates, **Then** the page month, Sankey, and income vs expenses chart are unchanged.
6. **Given** a month in the window with no expenses in the selected category, **When** viewing the chart, **Then** that month shows zero (not an error and not a missing month).
7. **Given** a selected category whose largest month in the window is much smaller than that window’s income or expense totals, **When** viewing the chart, **Then** the tallest bar still uses the full chart height for that category’s peak (it is not scaled against the income vs expenses chart).
8. **Given** the user switches to another category with a different peak, **When** the chart updates, **Then** bar heights rescale to the newly selected category’s peak in the window.
9. **Given** a non-empty expenses-by-category window, **When** viewing the chart, **Then** faint horizontal money guides cross the plot at round amounts below the tallest bar of the **selected category**, each labeled once with that amount; the peak / full-height amount is not stated as a label or legend, and there are no vertical lines between months.

---

### User Story 2 - Page Month Still Drives Every Cashflow Chart (Priority: P1)

The dashboard keeps a **single month control for the whole page**. Changing it updates the Sankey for that month and shifts the recent-month window for both bar charts so they end at the newly selected month. The category selector is local to the expenses-by-category chart.

**Why this priority**: The request is explicit that month selection stays page-wide; a second month picker on the new chart would split the dashboard story.

**Independent Test**: Select a non-current month; confirm Sankey data, income vs expenses window end, and category-chart window end all use that month; change category and confirm the month does not reset.

**Acceptance Scenarios**:

1. **Given** the user changes the page month, **When** the dashboard refreshes, **Then** the Sankey shows that month and both bar charts show the same fixed-length window ending at that month.
2. **Given** a category is already selected, **When** the user changes the page month, **Then** that category remains selected if it still appears in the new window’s category list; otherwise the chart falls back to the default category for the new window.
3. **Given** the user changes only the category, **When** the dashboard updates, **Then** the page month does not change.
4. **Given** a month with no expenses in any category in the window, **When** viewing the expenses-by-category chart, **Then** an empty state is shown without a broken diagram.

---

### User Story 3 - Shared Diagram Order on Personal and Household Dashboards (Priority: P1)

On both the personal dashboard and the household dashboard, the cashflow diagrams appear in this order: **(1) Sankey, (2) income vs expenses, (3) expenses by category**. The household chart uses household-scoped expenses and household expense categories, with the same window, selector behavior, and page-level month control. Personal account balances (and the transfer action) stay **above** that contiguous three-diagram stack, after the month control. Household who-owes-whom stays **below** the stack. The personal transaction list stays below the diagrams. The dashboards look the same in the diagram block; extras keep their current above/below placement.

**Why this priority**: The personal page currently shows income vs expenses above the Sankey; the household page already shows Sankey then bars. Aligning both is required for the dashboards to look the same.

**Independent Test**: Open personal and household dashboards with fixture data; confirm both show Sankey, then income vs expenses, then expenses by category; confirm household category totals use household expenses only.

**Acceptance Scenarios**:

1. **Given** the personal dashboard, **When** viewing the cashflow diagrams, **Then** they appear in order: Sankey, income vs expenses, expenses by category, with no other cashflow diagram inserted between them.
2. **Given** the household dashboard, **When** viewing the cashflow diagrams, **Then** they appear in the same order: Sankey, income vs expenses, expenses by category.
3. **Given** an active household member, **When** they open the household dashboard, **Then** the expenses-by-category chart is present, uses that household’s expenses for the same month window, and offers a category selector for household expense categories.
4. **Given** a non-member, **When** they try to view the household expenses-by-category chart, **Then** access is denied.
5. **Given** the household dashboard, **When** comparing layout to personal, **Then** who-owes-whom remains on the household page **below** the three cashflow diagrams (not between them); personal account balances and the personal transaction list do not appear on the household page.
6. **Given** the personal dashboard, **When** viewing from top to bottom, **Then** the month control is followed by account balances, then the three cashflow diagrams in FR-007 order, then the transaction list.

---

### Edge Cases

- Selected category has spend in some months of the window and none in others (zeros for empty months, months still shown).
- Window contains expenses but the selected month itself has none (chart still shows the window; Sankey shows its empty or shortfall month as today).
- Only one expense category exists in the window (selector still shown; that category is selected).
- Uncategorized expenses in the window appear under a single selectable Uncategorized option.
- Category renamed or removed after it was selected: selector and chart use the categories that exist for the current window; invalid selection falls back to the default.
- Very small amounts (1 minor unit) still appear with exact values.
- Own-account transfers are excluded from category expense totals.
- Personal settlement paid/received amounts are **not** mixed into ordinary category bars (they remain Sankey/income-vs-expense totals as specified in the settlements feature).
- Household chart does not include personal-only expenses or personal settlement ledger rows.
- Household category name collisions across members merge into one selectable category (same rule as the household Sankey).
- Empty window (no expenses in any category): empty state, no broken chart.
- Many expense categories in the selector remain usable (scrollable or otherwise fully choosable list).
- A category whose monthly totals are much smaller than income or total expenses still uses its own peak for bar height (not the other chart’s scale).
- Switching category rescales bars to the new category’s peak; the income vs expenses chart’s bar heights do not change.
- A selected category whose peak is too small for a round intermediate amount: money guides MAY be omitted; the chart MUST still not invent a full-height caption or vertical month lines.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Personal and household dashboards MUST each include an expenses-by-category diagram covering the same consecutive UTC-month window as the income vs expenses diagram (default: 6 months ending at the page-selected month).
- **FR-002**: The expenses-by-category diagram MUST show one bar (or equivalent comparable mark) per window month for the **currently selected** expense category. Bar heights MUST be scaled independently using the selected category’s maximum total in the visible window (zero months stay zero). Heights MUST NOT use the income vs expenses chart’s peak or that window’s total income or total expenses.
- **FR-003**: Users MUST be able to select which expense category the diagram shows. The selector is local to this diagram and MUST NOT change the page month or the other cashflow diagrams.
- **FR-004**: The selector MUST list expense categories that have at least one non-voided expense in the visible window, plus Uncategorized when uncategorized expenses exist in that window. Income categories MUST NOT appear.
- **FR-005**: When the diagram first loads for a window, the selected category MUST default to the expense category with the largest total in the **page-selected month**; if that month has no expenses, default to the category with the largest total in the window; ties break by category name.
- **FR-006**: Changing the page month MUST update the Sankey for that month and MUST shift both bar-chart windows so they end at that month. Category selection MUST persist across month changes when the same category is still in the new window’s list; otherwise FR-005 applies to the new window.
- **FR-007**: On both personal and household dashboards, cashflow diagrams MUST appear in this order, with no other cashflow diagram between them: (1) Sankey, (2) income vs expenses, (3) expenses by category.
- **FR-008**: Personal-only sections (account balances, transfers, transaction list) and household-only sections (who-owes-whom) MUST remain on their respective dashboards and MUST NOT be inserted between the three cashflow diagrams. On the personal dashboard, account balances (and the transfer action) MUST appear **above** the three-diagram stack, after the month control; the transaction list MUST appear **below** the stack. On the household dashboard, who-owes-whom MUST appear **below** the three-diagram stack.
- **FR-009**: The household expenses-by-category diagram MUST use household-scoped expenses only (same scope as the household Sankey and household income vs expenses chart).
- **FR-010**: Own-account transfers MUST be excluded from expenses-by-category totals.
- **FR-011**: Personal settlement received and paid amounts MUST NOT be included in expenses-by-category bars or in the category selector (they stay on the personal Sankey and personal income vs expenses totals as already specified).
- **FR-012**: Ordinary household payments the user made MUST appear in the personal category chart at their full paid amount and category, consistent with the personal Sankey (settlement is not used to rewrite the payment to a split share).
- **FR-013**: A month with no spend in the selected category MUST show zero for that month. A window with no expenses in any category MUST show an empty state without a broken diagram.
- **FR-014**: The expenses-by-category diagram MUST use the same money-guide rule as the income vs expenses chart (dashboard FR-027): faint **horizontal** guides at round amounts below this diagram’s tallest bar (the selected category’s peak), each labeled once with that amount. It MUST NOT state the full-height amount as a label or legend caption, and MUST NOT draw vertical lines between months. Guide amounts follow this diagram’s independent scale, not the income vs expenses peak.

### Security Requirements

- **SR-001**: Personal expenses-by-category amounts MUST be visible only to the owning signed-in user. Another user MUST NOT see this user’s category totals.
- **SR-002**: Household expenses-by-category amounts MUST be visible only to active members of that household. Non-members MUST be denied.
- **SR-003**: The personal chart MUST include only the signed-in user’s expenses (including household-tagged payments they made). Other members’ personal expenses MUST NOT appear on the personal chart.

### Calculation Requirements

- **CR-001**: For a selected category and UTC month, the bar amount MUST equal the exact sum of non-voided ordinary expense amounts in that category in that month (integer minor units). Uncategorized expenses sum into the Uncategorized option.
- **CR-002**: The expenses-by-category window MUST use the same UTC month bucketing and the same window length and end month as the income vs expenses chart.
- **CR-003**: For the page-selected month, a category’s bar MUST equal that category’s expense node on the Sankey for the same dashboard scope (personal or household), excluding leftover/shortfall and excluding settlement nodes.
- **CR-004**: Floating-point types MUST NOT be used for these money amounts or reconciliations.
- **CR-005**: Household category totals MUST aggregate by category name across members (name collisions merge), matching household Sankey expense nodes.
- **CR-006**: Within the expenses-by-category diagram, relative bar heights MUST match relative category totals for the window (a month whose selected-category total is twice another month’s MUST appear twice as tall, allowing only display rounding). Changing category MUST recompute that relative scale from the newly selected category’s window totals. The income vs expenses diagram’s scale MUST remain independent.

### Key Entities

- **Expense**: Amount, currency, effective date, owner, category (or uncategorized), and household tag when shared—without implying float storage.
- **Expense Category**: A named grouping of ordinary expenses. Uncategorized is a single fallback grouping, not a user-defined category.
- **Category Expense Trend**: Series of monthly ordinary-expense totals for one selected category across the dashboard bar-chart window; powers the new diagram on personal and household dashboards.
- **Dashboard Month Selection**: The single page-level UTC month that sets the Sankey month and the end of both bar-chart windows.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of fixture reviews, the expenses-by-category bars for a selected category match independent summation of that category’s ordinary expenses in each window month.
- **SC-002**: In 100% of compared months, the selected category’s bar for the page-selected month matches that category’s Sankey expense node on the same dashboard.
- **SC-003**: In UI review of both dashboards, 100% of pages show cashflow diagrams in order Sankey → income vs expenses → expenses by category, with no other cashflow diagram between them.
- **SC-004**: In 100% of acceptance runs, changing the category does not change the page month or the other two cashflow diagrams; changing the page month updates Sankey and both bar windows.
- **SC-005**: Users can switch category and read the new month bars in under 10 seconds in manual review (selector is visible and the chart updates without a full-page scavenger hunt).
- **SC-006**: In 100% of acceptance checks, another user cannot read this user’s personal category totals, and a non-member cannot read a household’s category totals.
- **SC-007**: In 100% of fixtures with two months at a 2:1 selected-category ratio, the taller bar is twice the shorter (within display rounding), including when both amounts are far below that window’s income and expense totals.
- **SC-008**: In UI review of non-empty category windows, 100% of expenses-by-category charts (personal and household) show horizontal money guides with amount labels on this chart’s scale, do not caption the full-height amount, and do not draw vertical month lines.

## Assumptions

- The bar-chart window stays **6 UTC months ending at the page-selected month**, matching the existing income vs expenses diagram.
- The new diagram is a **single series** (one bar per month for the selected category), visually comparable to the income vs expenses chart but not a second income series. Its bar heights use an **independent scale** (selected category’s peak in the window), not a shared scale with income vs expenses. Money guides follow that independent scale and the same no-full-height-caption / no-vertical-month-lines rule as the income vs expenses chart (FR-014).
- Only **one category** is selected at a time (no multi-select and no stacked “all categories” view in this feature).
- Category selection is **not persisted** across visits; each load uses FR-005. It is kept for the current visit when the user only changes month (FR-006).
- UTC calendar months remain the period boundary.
- Personal category totals use the same ordinary expenses as personal Sankey expense-category nodes (full household payments the user made; no transfers; no settlement legs).
- Household category totals use household-scoped ordinary expenses only, aggregated by category name, consistent with the household Sankey.
- Income vs expenses bars are unchanged in meaning (including personal settlement folding from the settlements feature); this feature does not add settlement as a selectable category.
- Personal account balances, transfer actions, and the transaction list remain on the personal dashboard; who-owes-whom remains on the household dashboard. Balances stay **above** the three-diagram stack; who-owes-whom and the personal transaction list stay **below** it.
- Aligning “dashboards look the same” means the **same three cashflow diagrams in the same order as a contiguous block**, not removing personal-only or household-only sections or moving balances below the charts.
- v1 does not add a separate month control on the new chart.
