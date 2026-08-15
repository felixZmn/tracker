# Data Model: Household Settle View UX

No persistent schema changes. `Settlement`, `SettlementTransfer`, household membership, and who-owes-whom derivation already exist. This feature adds a **view model** on the settle page.

## Existing ledger (read/mutate unchanged)

### Settlement

| Field | Role on Settle household |
|-------|--------------------------|
| householdId + yearMonth | Selected UTC month |
| status `active` | UI **settled**; no Settle/Re-settle |
| status `stale` | UI **out of date**; Re-settle offered |
| transfers | **Recorded** payments (payer, recipient, `amountMinor` decimal string, currency) |

Voided/superseded settlements are omitted by existing `getSettlement` (`status in active, stale`).

### Live obligation (who-owes-whom)

Same `computeSettlementObligations` output the household dashboard uses: `fromUserId`, `toUserId`, `amountMinor`. Status `live` | `active` | `stale` is derived from the current settlement row, not recalculated in the UI.

## Derived view: Settle month snapshot

Client-composed from who-owes-whom + optional settlement GET.

| Field | Rule |
|-------|------|
| yearMonth | Page `?month=` (default current UTC month) |
| currency | Household currency |
| uiStatus | `not_settled` \| `settled` \| `out_of_date` (see [research.md](./research.md)) |
| liveObligations | Always from who-owes-whom; shown when not settled **or** out of date |
| recordedPayments | From GET settlement when settled or out of date; empty when not settled |
| memberLabels | Same map as dashboard / settlement APIs |
| viewerUserId | Signed-in member; used only for **You** copy |
| primaryAction | `settle` \| `resettle` \| `none` |
| feedback | `idle` \| `settling` (with `settlingYearMonth`) \| `success` \| `error` (message + yearMonth) |
| resettleConfirmOpen | True only when out of date and user asked to re-settle |

### Obligation display row

| Field | Rule |
|-------|------|
| fromUserId / toUserId | Unchanged ids |
| amountMinor | Exact decimal string from API |
| line | `You owe {name}` / `{name} owes you` / `{name} owes {name}` per FR-002 |
| fallback | Distinguishable if labels missing (not identical `Member`) |

## State transitions

```text
not_settled --Settle (POST ok)--> settled + success feedback
not_settled --Settle (POST fail)--> not_settled + error feedback (preview remains)
settled --(household activity changes; server marks stale)--> out_of_date
out_of_date --Re-settle cancel--> out_of_date (no POST)
out_of_date --Re-settle confirm (POST ok)--> settled + success (recorded = live at confirm)
out_of_date --Re-settle confirm (POST fail)--> out_of_date + error
any --change ?month=--> load snapshot for new month; clear feedback that belonged to the old month
```

## Validation rules

- Amounts are never parsed as floats for totals; display via existing `formatMoneyDisplay`.
- Confirmation list MUST equal `liveObligations` at click time, not `recordedPayments`.
- `primaryAction === none` when `uiStatus === settled`.
- `primaryAction === settle` only when `not_settled`; `resettle` only when `out_of_date`.
- `viewerUserId` comes from the signed-in session on the settle page (RSC), not from the settlement payload.
- Non-members never receive this view (page `notFound` + existing API 403).
- Client-shown settle errors pass through `sanitizeSettleError` (SR-003).
- `canStartSettleAttempt(inFlight)` is false while a settle POST is in flight (SC-005).
