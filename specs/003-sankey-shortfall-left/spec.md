# Feature Specification: Sankey Shortfall on the Left

**Feature Branch**: `003-sankey-shortfall-left`

**Created**: 2026-08-09

**Status**: Implemented

**Input**: User description: "please adjust the sankey diagram: the leftover on the right side is ok, but the shortfall may be better on the left side"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Shortfall Appears as a Left-Side Source (Priority: P1)

A signed-in user opens a personal or household cashflow Sankey for a month where expenses exceed incomes. They see incomes on the left as today, plus a clear **shortfall** node also on the left that flows into the middle cashflow total, while expense categories remain on the right. Leftover months are unchanged: leftover stays on the right.

**Why this priority**: Shortfall on the right currently implies an “extra destination,” which misreads the story; placing shortfall on the left correctly frames it as the missing funding that completes cashflow into expenses.

**Independent Test**: Fixture a month with expenses greater than incomes; confirm left nodes include incomes and shortfall, middle equals income + shortfall (= expense total), right shows only expense categories (no shortfall node). Fixture a surplus month; confirm leftover remains on the right and no shortfall node appears.

**Acceptance Scenarios**:

1. **Given** a month where expense total exceeds income total, **When** the user views the Sankey, **Then** a shortfall node appears on the **left**, flows into the middle cashflow node, and no shortfall node appears on the right.
2. **Given** that shortfall month, **When** comparing amounts, **Then** shortfall equals expense total − income total (exact), and middle cashflow equals income total + shortfall (exact), which equals expense total.
3. **Given** a month where income total exceeds expense total, **When** the user views the Sankey, **Then** leftover remains on the **right** and no shortfall node appears on the left.
4. **Given** a month with only expenses and zero incomes, **When** viewing the Sankey, **Then** the left side shows shortfall equal to total expenses (and may have no income nodes), feeding the middle, with expense categories on the right.
5. **Given** an empty month, **When** viewing the dashboard, **Then** the empty state is shown without a broken diagram (unchanged).

---

### User Story 2 - Same Layout on Personal and Household Overviews (Priority: P2)

Wherever the cashflow Sankey is shown (personal dashboard and household dashboard), shortfall-left / leftover-right behavior is consistent.

**Why this priority**: Household and personal overviews share the same mental model; inconsistency would confuse users.

**Independent Test**: Repeat the shortfall and leftover fixtures on both personal and household dashboards; layouts match the rules in User Story 1.

**Acceptance Scenarios**:

1. **Given** a household month with shortfall, **When** opening the household dashboard Sankey, **Then** shortfall is on the left as on the personal dashboard.
2. **Given** a household month with leftover, **When** opening the household dashboard Sankey, **Then** leftover remains on the right.

---

### Edge Cases

- Month with incomes but no expenses (leftover on the right equals all income; no shortfall).
- Month with expenses but no incomes (shortfall on the left equals all expenses).
- Exact break-even month (income = expense): neither leftover nor shortfall node.
- Many income categories plus a shortfall label (labels remain readable on **both** sides; no clipping or truncation at either edge, including when labels are long).
- Very small shortfall amounts still shown with exact minor-unit values.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: When monthly expense total is greater than income total, the cashflow Sankey MUST show a shortfall node on the **left** that feeds the middle cashflow node.
- **FR-002**: When monthly income total is greater than expense total, the cashflow Sankey MUST show a leftover node on the **right** (unchanged from current intended surplus layout).
- **FR-003**: When income total equals expense total, the Sankey MUST NOT show a leftover node or a shortfall node.
- **FR-004**: Income category nodes MUST remain on the left; expense category nodes MUST remain on the right; the middle node MUST represent combined cashflow.
- **FR-005**: Personal and household cashflow Sankeys MUST use the same shortfall-left / leftover-right rules.
- **FR-006**: Empty months MUST continue to show an empty state without a broken diagram.

### Security Requirements

- **SR-001**: Sankey data MUST remain visible only to the owning user (personal) or active household members (household), unchanged from existing dashboard access rules.

### Calculation Requirements

- **CR-001**: Shortfall amount MUST equal expense total − income total in exact integer minor units when expenses exceed incomes.
- **CR-002**: Leftover amount MUST equal income total − expense total in exact integer minor units when incomes exceed expenses.
- **CR-003**: In a shortfall month, middle cashflow MUST equal income total + shortfall and MUST equal expense total (exact).
- **CR-004**: In a leftover month, middle cashflow MUST equal income total, and leftover + expense total MUST equal income total (exact).
- **CR-005**: Floating-point types MUST NOT be used for these money amounts or reconciliations.

### Key Entities

- **Cashflow Overview**: Month-scoped income totals by category, expense totals by category, leftover or shortfall; powers the Sankey.
- **Shortfall**: The exact amount by which expenses exceed incomes for the month; presented as a left-side source into cashflow.
- **Leftover**: The exact amount by which incomes exceed expenses for the month; presented as a right-side destination from cashflow.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of shortfall fixtures, the Sankey places shortfall on the left and not on the right.
- **SC-002**: In 100% of leftover fixtures, leftover remains on the right and no left-side shortfall appears.
- **SC-003**: In 100% of tested months, shortfall or leftover matches independent arithmetic (CR-001 / CR-002).
- **SC-004**: In 100% of shortfall fixtures, middle cashflow equals income + shortfall and equals expense total.
- **SC-005**: Personal and household Sankeys both pass SC-001–SC-004 in acceptance checks.
- **SR-check**: Non-members still cannot open household Sankey data in acceptance tests (existing authz preserved).

## Assumptions

- This feature only changes Sankey **layout meaning** for shortfall vs leftover; it does not change how monthly income/expense totals are computed.
- Break-even months omit both leftover and shortfall nodes.
- Label readability / padding rules from prior dashboard work still apply: **both** left and right Sankey labels MUST stay fully visible (no clipping or truncation). Side space MUST grow with the longest label on that side; a fixed inset that only fits short names is not enough.
- UTC calendar months remain the period boundary for cashflow overviews.
- No new user-facing settings are required; the layout rule is always on.
