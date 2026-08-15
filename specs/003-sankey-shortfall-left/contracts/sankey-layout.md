# Contract: Cashflow Sankey Layout

HTTP OpenAPI for cashflow overview is **unchanged** from feature 002. This contract describes the pure layout function consumers rely on.

## Function

`buildSankeyModel(data: SankeyCashflowInput): SankeyModel | null`

### Input

```ts
{
  incomes: { label: string; amountMinor: string }[];
  expenses: { label: string; amountMinor: string }[];
  leftoverMinor: string; // signed integer minor units as decimal string
}
```

### Output invariants

1. **Null**: when there are no positive-value links (empty month).
2. **Leftover (`leftoverMinor > 0`)**:
   - Exactly one node with `kind: "leftover"`, `side: "right"`.
   - Link `hub → leftover` with value = leftover.
   - No `shortfall` node.
3. **Shortfall (`leftoverMinor < 0`)**:
   - Exactly one node with `kind: "shortfall"`, `side: "left"`.
   - Link **`shortfall → hub`** with value = `|leftoverMinor|`.
   - No `leftover` node; no right-side shortfall.
4. **Break-even (`leftoverMinor = 0`)**: neither leftover nor shortfall node.
5. **Sides**: all `income` and `shortfall` nodes have `side: "left"`; all `expense` and `leftover` have `side: "right"`; hub is `middle`.
6. **Conservation (shortfall)**: sum of inbound hub link values = sum of outbound hub link values = expense total (when only expenses + shortfall/incomes as specified).
7. **Conservation (leftover)**: sum of inbound hub = income total; sum of outbound = expense total + leftover.

## UI consumer rules

`CashflowSankey` MUST place labels for `side === "left"` end-anchored to the left of the node rect (including shortfall), and `side === "right"` start-anchored to the right of the node rect.

Left and right side insets MUST be large enough for the longest label on that side (including the gap from the node and a small edge margin) so every label stays entirely inside the SVG. The SVG width MAY exceed the default chart width when labels are long. Labels MUST NOT be clipped or truncated at either edge (dashboard FR-003; settlements FR-014).
