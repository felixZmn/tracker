# Contract: Spent by member card

UI contract for the household dashboard card. Money on the wire is the [spend-by-member API](./openapi.yaml). The card displays those strings with `formatMoneyDisplay`. It does not add the lines in the browser.

## Placement

| Item | Contract |
|------|----------|
| Page | Existing household dashboard `/households/{householdId}/dashboard` |
| Month | The page’s existing month control. This card MUST NOT render `MonthSwitcher` or another month control |
| Order | `CashflowSankey`, then `IncomeExpenseBars`, then `CategoryExpenseBars`, then this card, then `WhoOwesWhomPanel`, then `TransactionList` |
| Account balances | Still absent (`AccountBalanceList` stays off this view) |
| Authz | Same as the other household dashboard panels: active member only |

## Load

- Request `GET /api/v1/households/{householdId}/dashboard/spend-by-member?yearMonth=` in the same fetch as cashflow, trends, category trends, who-owes-whom, and transactions.
- When `householdId` or `yearMonth` changes, clear this card’s state before the request resolves, in the same way `setTransactions(null)` runs before `Promise.all`.
- While the state is clear, show a short loading line. Do not keep the previous household or month on screen, and do not pass an empty member list (that would look like nobody belongs).
- On failure, the view’s existing single error message covers this card too.
- After a successful save or void from the household transaction list, the existing dashboard reload includes this request.

## Card

- Chrome matches who-owes-whom: bordered surface, no settlement status badge.
- Heading: **Spent by member**.
- One row per `members` entry, in response order. Do not sort again.
- Each row shows `label` and `formatMoneyDisplay(amountMinor, currency)`.
- A final **Total** row shows `formatMoneyDisplay(totalMinor, currency)`.
- A current member at `"0"` is still a row. There is no separate empty-state sentence that hides the roster.
- Do not list expense titles, categories, recorders, account names, or `userId`.
- Do not offer edit or void on this card.

## Copy

- Heading: Spent by member.
- Total label: Total.
- Loading: Loading spending…
