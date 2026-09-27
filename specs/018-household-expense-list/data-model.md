# Data Model: Household Expense and Income List

No persistent schema changes. Household incomes and expenses are existing `Transaction` rows. This feature adds a **derived** month list for one household.

## Entities (existing ledger)

### Household income or expense (`Transaction`)

| Field | Role in this list |
|-------|-------------------|
| id | Row identity |
| householdId | Must equal the household being viewed. Null and other household ids are excluded |
| userId | Member the money belongs to (owner). May be a former member |
| type | `income` or `expense` only. `transfer` and `settlement` are excluded |
| title | Row title |
| amountMinor | Positive integer minor units. Displayed with the existing income `+` / expense `−` prefix. Never rewritten by this read |
| currency | Household currency already stored on the row (members must match the household currency) |
| effectiveAt | UTC month filter and primary sort (newest first) |
| createdAt | Tie-break when `effectiveAt` is equal (newer first) |
| voidedAt | Null → include; set → omit |
| createdViaProxy | Drives “Recorded for you” only when the viewer is `userId` |
| createdByUserId / updatedByUserId | Recorder and last editor, same attribution as the personal list |
| accountId | Present on the existing transaction payload so edit can load the owner’s account. Not shown as an account name on the row |

### Household member

Not a new record. Active `HouseholdMembership` is the view gate. The list query does **not** join “owner is still active”, so a former member can still be named on a historical row.

### Viewer

The signed-in user. The route and the service both require an active membership in this household. The client receives that user’s id only to choose the “Recorded for you” label.

## Derived view: Household transaction list

`GET /api/v1/households/{householdId}/dashboard/transactions?yearMonth=YYYY-MM`

| Field | Rule |
|-------|------|
| yearMonth | Echo of the requested UTC month |
| items | Every matching transaction, ordered by `effectiveAt` desc, then `createdAt` desc |
| items[] | Same object as `serializeTransaction` with `owner`, `recordedBy`, and `lastUpdatedBy` (id, name, email) |

No list-level total field. Callers that need the month totals use the existing household cashflow overview.

### Include row when all of these hold

```
householdId = requested household
voidedAt is null
type is income or expense
effectiveAt is inside utcMonthRange(yearMonth)
```

### Invariants

- Sum of `items` where `type=income` `amountMinor` equals `getHouseholdCashflowOverview` `incomeTotalMinor` for that household and month.
- Sum of `items` where `type=expense` `amountMinor` equals that overview’s `expenseTotalMinor`.
- Two active members receive the same `items` for the same household and month.
- A non-member receives no items (403).
- Personal-only rows (`householdId` null), other-household rows, transfers, settlement entries, and voided rows are absent.
- Reading the list does not change `amountMinor`, split shares, or settlement status.

## State transitions

None introduced. Void and edit stay on the existing transaction commands. After a successful command from this screen, the client refetches this list and the household dashboard reads so the invariants hold again.

## Edit authority (unchanged)

`assertCanSharedListMutate` remains the only mutate check:

- The owner may change their row.
- Another active member may change it when the owner is still an active member of the row’s `householdId`.
- Otherwise the change is rejected and the stored row stays as it was.

The list does not store or return a separate permission bit.
