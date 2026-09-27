# Quickstart: Household Expense and Income List

## Prerequisites

- `pnpm install`
- `DATABASE_URL` for integration tests (same as existing household cashflow suites)

## Automated checks

```bash
pnpm exec vitest run \
  tests/unit/dashboard-layout.test.ts \
  tests/integration/household-transaction-list.test.ts \
  tests/contract/openapi-smoke.test.ts
```

Expected after implementation (see [plan.md](./plan.md) and [tasks.md](./tasks.md)):

- Two members of household A, September: A’s household expense 100 and B’s household income 250 both appear for A and for B, with owner names and exact `amountMinor` strings
- A’s personal-only expense, A’s transfer, A’s settlement entry, and a household-B expense in the same month are absent from A’s list
- A voided household expense is absent
- A former member’s September household expense still appears for a current member; the former member’s request returns 403
- A pending invitee and a stranger receive 403 and no items
- Sum of listed income minor units equals that month’s household cashflow `incomeTotalMinor`; expense sum equals `expenseTotalMinor`
- Later `effectiveAt` comes first; equal dates break by later `createdAt`
- An empty month returns `items: []`
- `dashboard-layout.test.ts`: household view order is Sankey → income vs expenses → category → who-owes-whom → transaction list; no account-balance list
- Contract smoke lists the 018 path `/households/{householdId}/dashboard/transactions` (see [contracts/openapi.yaml](./contracts/openapi.yaml))

## Manual UI smoke

- [ ] Open a household dashboard that has household incomes and expenses this month. Under who-owes-whom, a Transactions list shows every member’s rows for the selected month, with title, income or expense, date, signed amount, and who the money belongs to.
- [ ] Change the month with the existing control. The list follows. A month with none shows “No transactions this month yet.” and no rows from the other month.
- [ ] Switch to another household. That list is only the new household.
- [ ] A household expense recorded by someone else names that person. “Recorded for you” appears only on the owner’s own proxy row.
- [ ] Edit an amount you are already allowed to change. After save, the row and the household income/expense totals show the new exact amount.
- [ ] A personal-only transaction from the same month does not appear here; it still appears on the personal dashboard.

## References

- [data-model.md](./data-model.md) — include rules and cashflow invariants
- [contracts/openapi.yaml](./contracts/openapi.yaml) — list endpoint and error statuses
