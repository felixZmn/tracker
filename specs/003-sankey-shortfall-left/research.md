# Research: Sankey Shortfall on the Left

## Decision: Move shortfall to left as a source link

**Decision**: When `leftoverMinor < 0`, emit a `shortfall` node with `side: "left"`, id `left:shortfall`, and a link **from shortfall → hub**. Do not emit a right-side shortfall destination.

**Rationale**: Shortfall means funding is missing; modeling it as a left-side source into Cashflow matches the narrative that incomes plus the gap fund expenses. Leftover stays a right-side destination (hub → leftover).

**Alternatives considered**:
- Keep shortfall on the right (current): rejected — reads as an extra expense destination.
- Split hub differently for shortfall months: rejected — more complex and breaks the single Cashflow hub pattern.

## Decision: Keep signed leftoverMinor API unchanged

**Decision**: Server cashflow overview continues to return signed `leftoverMinor` (positive leftover, negative shortfall, zero break-even). Layout interprets the sign.

**Rationale**: No OpenAPI or aggregation changes; personal and household already share this DTO. Minimizes scope and risk.

**Alternatives considered**:
- Separate `shortfallMinor` field: rejected — redundant and requires API/contract churn for a presentation change.

## Decision: Stack shortfall after income nodes

**Decision**: Append the shortfall node after all income category nodes (same relative placement as leftover after expense nodes on the right).

**Rationale**: Symmetric with leftover; predictable for tests; incomes remain the primary left labels.

**Alternatives considered**:
- Shortfall first (above incomes): valid UX but less symmetric; defer unless usability feedback demands it.
- Sort shortfall with incomes by amount: unnecessary complexity for v1.

## Decision: Fix UI label anchoring by side

**Decision**: `CashflowSankey` must place labels using `node.side` (or treat `kind === "shortfall"` like left incomes). Today it assumes only `income` is left-anchored; moving shortfall left without this fix would put “Shortfall” labels on the wrong side of the rect.

**Rationale**: Visual correctness depends on both the model and the renderer.

**Alternatives considered**:
- Rely only on d3 node x-coordinates without kind/side: possible later; explicit side is already on the model and is clearer for tests.

## Decision: Hub amount semantics for shortfall months

**Decision**: In shortfall months, inbound link values to the hub equal income totals + shortfall; outbound link values equal expense totals. Hub displayed total remains the conserved cashflow (expense total). In leftover months, behavior unchanged (hub = income total; outbound = expenses + leftover).

**Rationale**: Conserves Sankey mass and matches CR-003 / CR-004.

**Alternatives considered**:
- Hub always = income only with shortfall as a right “debt” node: rejected by product direction.
