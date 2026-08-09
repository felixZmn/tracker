# Data Model: Sankey Shortfall on the Left

No persistent schema changes. This feature only reshapes the in-memory Sankey graph derived from an existing cashflow overview DTO.

## Entities (view / layout)

### Cashflow Overview (unchanged DTO)

| Field | Type | Notes |
|-------|------|--------|
| incomes | `{ label, amountMinor }[]` | Positive category totals |
| expenses | `{ label, amountMinor }[]` | Positive category totals |
| leftoverMinor | signed decimal string (integer minor units) | `>0` leftover, `<0` shortfall, `0` break-even |
| currency | string | Display only |

Relationships: produced by existing personal/household cashflow services; consumed by `buildSankeyModel`.

### Sankey Model Node

| Field | Type | Notes |
|-------|------|--------|
| id | string | Stable within a build (e.g. `left:shortfall`, `right:leftover`) |
| name | string | Display label (`Shortfall`, `Leftover`, category name, `Cashflow`) |
| kind | `income` \| `hub` \| `expense` \| `leftover` \| `shortfall` | Styling + semantics |
| side | `left` \| `middle` \| `right` | Layout column |
| amountMinor | bigint | Exact amount for the node |

### Sankey Model Link

| Field | Type | Notes |
|-------|------|--------|
| sourceId | string | Node id |
| targetId | string | Node id |
| value | number | Positive link magnitude for d3 (derived from minor units; not a money store) |

## Layout rules (validation)

| Condition | Nodes | Links |
|-----------|-------|-------|
| `leftoverMinor > 0` | incomes left, hub middle, expenses + leftover right | income→hub; hub→expense; hub→leftover |
| `leftoverMinor < 0` | incomes + shortfall left, hub middle, expenses right | income→hub; **shortfall→hub**; hub→expense |
| `leftoverMinor = 0` | incomes left, hub middle, expenses right | no leftover/shortfall nodes |
| no positive links | model `null` (empty state) | — |

## State transitions

N/A — ephemeral view model rebuilt per request/render from overview DTO.
