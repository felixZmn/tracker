# Quickstart: Personal Sankey Settlements

## Prerequisites

- `pnpm install`
- `DATABASE_URL` for integration tests (same as existing cashflow/settlement suites)

## Automated checks

```bash
pnpm exec vitest run \
  tests/unit/cashflow.test.ts \
  tests/unit/cashflow-totals.test.ts \
  tests/unit/sankey-layout.test.ts \
  tests/integration/cashflow-settlements.test.ts \
  tests/integration/trends.test.ts \
  tests/integration/household-cashflow.test.ts \
  tests/contract/openapi-smoke.test.ts
```

Expected after implementation (see [plan.md](./plan.md) and [tasks.md](./tasks.md)):

- Personal cashflow for a month with 100 grocery (user paid) + 50 settlement received → incomes include `Settlements received — {name}` 50, expenses still include Groceries 100, leftoverMinor `-50`
- Two households → two labeled settlement nodes (received and/or paid not netted)
- Voided settlement rows omitted; stale non-voided rows included
- 1 minor-unit settlement still appears; own-account transfer does not change cashflow or trend totals
- Settlement posted for July does not appear in August personal cashflow
- Personal trends month totals match that cashflow income/expense totals; another user does not see this user’s settlement totals
- Household cashflow/trends still exclude `type=settlement`
- Another user cannot read this user’s cashflow

Contract smoke lists 009 personal cashflow/trends semantics (see [contracts/openapi.yaml](./contracts/openapi.yaml)).

## Manual UI smoke

1. Sign in; record a household expense you paid; settle the month.
2. Personal dashboard for that UTC month: Sankey shows the full household category expense **and** a left-side settlements-received node for that household; leftover/shortfall matches income − expense including the settlement.
3. At a glance, the settlement node label names the household and received vs paid (SC-002), and the **full** label is visible on that side with no clipping on the other side either (SC-009 / FR-014).
4. Income vs expense bars: still two bars; income includes received, expense includes paid.
5. Open the household dashboard for the same month: Sankey/bars still show household incomes/expenses only (no personal settlement nodes).
6. Re-settle after an edit: voided old legs disappear from the personal overview; new legs appear.

## References

- [data-model.md](./data-model.md) — aggregation rules
- [contracts/openapi.yaml](./contracts/openapi.yaml) — personal vs household semantics
