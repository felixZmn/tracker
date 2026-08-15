# Contract: Household Settle View UI

UI contract for Settle household. **No new HTTP paths.** Money remains decimal integer strings (minor units).

## Page

| Item | Contract |
|------|----------|
| Path | `/households/{householdId}/settle` |
| Month | `?month=YYYY-MM` (same as dashboards). Missing/invalid → current UTC month |
| Month control | `MonthSwitcher` with `basePath=/households/{householdId}/settle` |
| Authz | Signed-in **member** only; non-member → not found (same as household dashboard) |
| Props into panel | `householdId`, `yearMonth`, `viewerUserId` (signed-in member) |
| Month control | On the **page** (`MonthSwitcher`); the panel MUST NOT render a second month picker |
| Load action | **Must not exist** |

## Household dashboard link

| Label | Href |
|-------|------|
| Settle month | `/households/{householdId}/settle?month={dashboardYearMonth}` |

## Existing APIs (reuse)

| Method | Path | Settle view use |
|--------|------|-----------------|
| GET | `/api/v1/households/{householdId}/dashboard/who-owes-whom?yearMonth=` | Live obligations + `live`/`active`/`stale` |
| GET | `/api/v1/households/{householdId}/settlements/{yearMonth}` | Recorded transfers when not `live`; `not_found` → not settled |
| POST | `/api/v1/households/{householdId}/settlements` body `{ yearMonth }` | Settle and Re-settle |

Wire status tokens stay on the API. The page maps them:

| API status | Visible status | Primary control |
|------------|----------------|-----------------|
| `live` | Not settled yet | Settle |
| `active` | Settled | (none) |
| `stale` | Out of date | Re-settle |

## Lists

- **Not settled yet**: live obligations only (or “everyone is square”).
- **Settled**: recorded payments only.
- **Out of date**: recorded payments **and** current live obligations; helper text that household activity changed after the last settlement.
- Viewer rows: **You owe {name}** / **{name} owes you**. Other rows: **{name} owes {name}**.
- Amounts: `formatMoneyDisplay` of API minor-unit strings (exact).

## Settle / Re-settle feedback

1. Click Settle (not settled) → control busy (“Settling…”) within 1s; ignore further clicks until finished.
2. Success → on-page confirmation naming `yearMonth`; UI status Settled; recorded list = POST transfers.
3. Failure → on-page error via `sanitizeSettleError` (API validation message if it is already generic, else “Could not settle this month”); never other members’ emails, credentials, or other-household data; preview remains; control enabled again. A POST rejected for nothing to settle is this failure path, not success.
4. Re-settle → in-page confirm listing **live** obligations; cancel = no POST; confirm = same busy/success/error as Settle.
5. Feedback is tagged with `yearMonth`; changing month replaces it.

## Copy (English)

- Page title: Settle household.
- Helper: settling records the listed payments on each member’s default account for that UTC month (no “pairwise” / `stale` / `active` on **this page**).
- Empty: everyone is square for this month (or equivalent).
- Dashboard who-owes-whom badges are out of scope for this copy.

## Non-goals

- New settle-view REST resource.
- Changes to settlement calculation or default-account posting.
- Global toast/notification bus.
- Changing household dashboard who-owes-whom besides the Settle month href.
