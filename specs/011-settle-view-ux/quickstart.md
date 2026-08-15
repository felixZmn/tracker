# Quickstart: Household Settle View UX

## Prerequisites

- `pnpm install`
- `DATABASE_URL` for integration tests (same as existing settlement / who-owes suites)

## Automated checks

```bash
pnpm exec vitest run \
  tests/unit/settle-view.test.ts \
  tests/unit/settle-layout.test.ts \
  tests/integration/settle-view.test.ts \
  tests/integration/settlement.test.ts
```

Expected after implementation (see [plan.md](./plan.md) and [contracts/settle-view-ui.md](./contracts/settle-view-ui.md)):

- Status map: who-owes `live` → not settled + Settle; `active` → settled + no action; `stale` → out of date + Re-settle
- Obligation copy: viewer as payer → `You owe {name}`; viewer as recipient → `{name} owes you`; otherwise names; two missing labels are not both identical `Member`
- `viewerUserId` is passed from the settle page into `SettlementPanel`; `MonthSwitcher` is on the page only
- Settle page source includes `MonthSwitcher` and `?month=`; does **not** include a Load control; dashboard “Settle month” href includes `month=`
- For a fixture month, Settle household live amounts equal `getWhoOwesWhom` people and amounts (You-copy allowed)
- After POST settle, recorded list amounts equal the settlement transfers; UI has no Re-settle while status is active
- For a stale month, confirmation list equals live obligations, not the previous recorded transfers; **cancel** does not change `getSettlement`
- `canStartSettleAttempt(true)` is false (double-click / in-flight)
- `sanitizeSettleError` does not echo another user’s email; “nothing to settle” is a **failure**, not success
- Existing `settlement.test.ts` still exact (math and posting unchanged)
- Non-member cannot read settlement / who-owes-whom for that household

## Manual UI smoke

- [ ] Open Settle household with no query: current UTC month, `MonthSwitcher`, no Load, readable status.
- [ ] From household dashboard on a non-current month, click Settle month: settle page shows **that** month in the address and the view.
- [ ] Unsettled month with known debts: live “You owe …” / names; Settle → busy then success; month becomes settled; Re-settle absent.
- [ ] Failed settle (e.g. nothing to settle): error visible; can try again; not shown as a successful empty settlement.
- [ ] Out-of-date month: recorded + live lists; Re-settle confirm shows **live** amounts; cancel leaves recorded payments; confirm updates to settled.
- [ ] Double-click Settle: only one attempt; busy until it finishes (one-second appearance is this smoke, not a unit timer).
- [ ] Change month while a success message is showing: message does not apply to the new month.

## References

- [data-model.md](./data-model.md) — view snapshot and transitions
- [contracts/settle-view-ui.md](./contracts/settle-view-ui.md) — status/action and existing APIs
