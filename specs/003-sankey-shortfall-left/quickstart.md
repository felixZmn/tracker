# Quickstart: Validate Sankey Shortfall on the Left

## Prerequisites

- Repo dependencies installed (`pnpm install`)
- No database required for unit layout tests

## Automated checks

```bash
pnpm exec vitest run tests/unit/sankey-layout.test.ts
```

**Expected**:
- Leftover month: leftover node on the **right**; hub → leftover link
- Shortfall month: shortfall node on the **left**; shortfall → hub link; no right shortfall
- Break-even / empty cases pass as before
- Label bounds still inside chart padding

## Manual UI smoke (optional)

1. Start the app (`pnpm dev`) and sign in.
2. Pick a personal month where expenses &gt; incomes → Sankey shows **Shortfall** on the left feeding Cashflow; expenses only on the right.
3. Pick a month where incomes &gt; expenses → **Leftover** still on the right.
4. Open a household dashboard with a shortfall month → same left-shortfall layout.

## Contract reference

See [contracts/sankey-layout.md](./contracts/sankey-layout.md) for exact side/link invariants.
