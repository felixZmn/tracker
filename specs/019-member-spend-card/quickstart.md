# Quickstart: Spend by Member

## Prerequisites

- `pnpm install`
- `DATABASE_URL` for integration tests (same as existing household cashflow suites)

## Automated checks

```bash
pnpm exec vitest run \
  tests/unit/dashboard-layout.test.ts \
  tests/integration/household-spend-by-member.test.ts \
  tests/contract/openapi-smoke.test.ts
```

Expected after implementation (see [plan.md](./plan.md) and [tasks.md](./tasks.md)):

- Two current members, December: A’s household expense 100 and no expense for B returns lines A `"100"`, B `"0"`, `totalMinor` `"100"`, for both viewers
- That `totalMinor` equals the household cashflow `expenseTotalMinor` for the same month
- A household expense recorded by A for B counts entirely on B
- A household expense of 100 that is split evenly still counts as `"100"` on the person it belongs to and adds nothing to the other person
- A’s personal-only expense, A’s household income, A’s transfer, A’s settlement entry, and a household-B expense in the same month do not change A’s household card
- A voided household expense is not included
- A former member with a non-zero December household expense is still a line for a current member; the former member’s request returns 403
- A former member with no remaining included spending is absent; a pending invitee is absent and receives 403
- An empty month lists every current member at `"0"` and `totalMinor` `"0"`
- Lines are highest amount first; equal amounts follow label, then email, then `userId`
- `dashboard-layout.test.ts`: household view order is Sankey → income vs expenses → category → Spent by member → who-owes-whom → transaction list; the card state is cleared before the dashboard fetch; no account-balance list
- Contract smoke lists the 019 path `/households/{householdId}/dashboard/spend-by-member` (see [contracts/openapi.yaml](./contracts/openapi.yaml))

## Manual UI smoke

- [ ] Open a household dashboard with household expenses this month. After expenses by category and before who-owes-whom, a Spent by member card lists each person and a total.
- [ ] A member who spent nothing is on the card at zero. The total matches the household expense total for the month.
- [ ] An expense recorded for someone else counts on that person, not on the recorder. A split does not cut the amount in half on this card. Who owes whom is unchanged.
- [ ] Change the month with the existing control. The card follows. A month with no household expenses still lists current members at zero and does not keep the previous month’s amounts.
- [ ] Switch household. The card is only the new household.
- [ ] Void or edit a household expense from the transaction list. The card’s amounts match the new expense total.
- [ ] A personal-only expense from the same month does not change the card.

## References

- [data-model.md](./data-model.md) — who is included and the cashflow invariant
- [contracts/openapi.yaml](./contracts/openapi.yaml) — read endpoint and error statuses
- [contracts/spend-by-member-ui.md](./contracts/spend-by-member-ui.md) — placement, copy, and loading
