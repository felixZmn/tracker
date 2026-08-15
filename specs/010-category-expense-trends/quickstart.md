# Quickstart: Category Expense Trends

## Prerequisites

- `pnpm install`
- `DATABASE_URL` for integration tests (same as existing cashflow/trend suites)

## Automated checks

```bash
pnpm exec vitest run \
  tests/unit/category-trends.test.ts \
  tests/unit/dashboard-layout.test.ts \
  tests/integration/category-trends.test.ts \
  tests/integration/household-category-trends.test.ts \
  tests/contract/openapi-smoke.test.ts
```

Expected after implementation (see [plan.md](./plan.md) and [tasks.md](./tasks.md)):

- Groceries 80 in July and 40 in August → August bar is half of July when Groceries is selected (independent scale; income/expense totals may be much larger)
- Same August Groceries total equals the personal (or household) Sankey expense node labeled Groceries
- Default category is the largest in `endMonth`; equal totals break by name
- Uncategorized expenses appear as label `Uncategorized`; empty window → empty `categories` and null default
- Personal settlement received/paid and own-account transfers do **not** change category series; a 100 household grocery the user paid still appears as 100 Groceries
- Two household members both booking “Rent” merge into one household series
- Another user cannot read personal category-trends; a non-member cannot read household category-trends
- User A’s personal series omit user B’s personal expenses (SR-003)
- `dashboard-layout.test.ts`: personal page MonthSwitcher → balances extras → Sankey → income vs expenses then category; household Sankey → bars → category → who-owes-whom; category chart has no month control
- Contract smoke lists 010 `/dashboard/category-trends` and household `category-trends` (see [contracts/openapi.yaml](./contracts/openapi.yaml))

## Manual UI smoke

Complete all of the following (SC-003, SC-004, SC-005):

- [ ] Personal dashboard top-to-bottom: month control, account balances, **Sankey**, **Income vs expenses**, **Expenses by category**, transactions. No other cashflow diagram between those three.
- [ ] Household dashboard: same three diagrams in that order; who-owes-whom below. No personal balances or transaction list.
- [ ] Category selector lists in-window expense categories. Changing it does **not** change the URL `?month=` or the other two diagrams. Bars rescale to that category’s peak in under 10 seconds.
- [ ] Both bar charts: faint horizontal money guides with amount labels; no full-height caption; no vertical lines between months (SC-008; income vs expenses: dashboard FR-027).
- [ ] Change the page month: Sankey and both bar windows follow; the previous category stays selected if it still has spend in the new window.

## References

- [data-model.md](./data-model.md) — grouping and default-label rules
- [contracts/openapi.yaml](./contracts/openapi.yaml) — personal vs household endpoints
