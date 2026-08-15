# Research: Category Expense Trends

## Decision: One DTO with every in-window category series

**Decision**: `GET .../category-trends?endMonth&months` returns all expense categories that have spend in the window, each with a full month series (zeros filled). The client selects a category locally. The server also returns `defaultCategoryLabel` for first load (FR-005). Changing category does not refetch or change `?month=` on the page.

**Rationale**: FR-003 requires the selector not to change the page month or other charts. A per-category query would add latency and invite putting the category in the URL. Typical category counts are small; one window query is enough.

**Alternatives considered**:
- Query param `category`: extra round-trip per switch; harder to keep month URL-only.
- Embed series on existing `/dashboard/trends`: mixes income/expense totals with category breakdown; household and personal trend consumers would change for no benefit.

## Decision: Group by category name (same as Sankey)

**Decision**: Bucket ordinary expenses with `category?.name ?? "Uncategorized"`. Personal and household use the same label key. Name collisions merge (CR-005 / CR-003). Selector identity is the label string, not `categoryId`.

**Rationale**: Personal and household Sankey expense nodes already merge by name. Matching that label is the only way CR-003 (selected month’s bar = Sankey node) holds without a second grouping rule.

**Alternatives considered**:
- Personal by `categoryId`, household by name: two selector models and CR-003 would fail when two ids share a name.
- Include settlement labels as fake categories: rejected by FR-011.

## Decision: Query `type=expense` only

**Decision**: Category trends include non-voided `type=expense` rows in the UTC window. Exclude `transfer` and `settlement`. Personal query filters `userId`; household query filters `householdId` (after membership check). Household-tagged personal expenses appear at full amount on the personal chart.

**Rationale**: FR-010–FR-012. Settlements stay on Sankey / income vs expenses (009). Transfers are not expenses.

**Alternatives considered**:
- Subtract settlement from household payments: rejected by spec (full payment stays).
- Include settlement paid under Uncategorized: would disagree with Sankey category nodes.

## Decision: Independent CSS scale; money stays bigint/strings

**Decision**: Bar **values** are integer minor units (string on the wire). Height uses `value / max(selected series)` as a 0–1 ratio for CSS only — same pattern as `IncomeExpenseBars`. Max is the selected category’s peak in the window, recomputed on category change. Do not use income/expense totals as max. Horizontal money guides use this chart’s peak (round amounts below it, labeled once); do not caption full height and do not draw vertical month lines (FR-014 / dashboard FR-027).

**Rationale**: Clarification A (independent scale). Constitution forbids float **money**; a display ratio is already used on the income vs expenses chart.

**Alternatives considered**:
- Shared Y-axis with income vs expenses: rejected by clarify.
- Scale to total expenses: rejected by clarify.
- Full-height caption (or repeating the peak as a top label) and vertical month lines: rejected — FR-014 is horizontal amount guides only.

## Decision: Default category on the server; persist selection only in component state

**Decision**: `defaultCategoryLabel` = category with the largest total in `endMonth`; if that month is all zeros for expenses, largest window total; ties `localeCompare` on label. On month change, keep the current label if it is still in `categories`; otherwise apply the new default. Do not persist across visits or in the URL.

**Rationale**: FR-005 / FR-006 / assumptions. Server default is testable with exact bigint comparison.

**Alternatives considered**:
- Always first alphabetical: weaker first paint (often not the user’s biggest spend).
- Cookie/localStorage: extra state, not requested.

## Decision: Layout split, not a new page

**Decision**: Personal: `MonthSwitcher` → `DashboardExtras` (balances + transfer only) → Sankey → `DashboardTrendCharts` (income vs expenses, then category) → transactions. Household: existing header/month → Sankey → income vs expenses → category → who-owes-whom. Shared `CategoryExpenseBars` on both.

**Rationale**: Clarification A (balances above, who-owes-whom below) and FR-007/FR-008. Today personal renders bars *inside* extras *above* Sankey; extras must lose the bars so the three diagrams stay contiguous.

**Alternatives considered**:
- Move balances below charts: rejected by clarify.
- Duplicate category chart markup per dashboard: rejected (constitution simplicity).
