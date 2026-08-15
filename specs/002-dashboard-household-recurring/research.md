# Research: Dashboard, Household Overview & Recurring Transactions

## 1. Sankey layout (incomes → middle → expenses)

**Decision**: Keep server cashflow DTO shape (`incomes[]`, `expenses[]`, totals, leftover) from 001; fix the client Sankey builder so left nodes are income categories, one middle “Cashflow” node equals income total, right nodes are expense categories plus leftover/shortfall. Size left and right side space to the **longest label on that side** so labels are never clipped; the chart may grow horizontally or scroll. A fixed side inset that only fits short names is not sufficient (FR-003 / SC-002).

**Rationale**: Math already server-owned; defect is presentation + node wiring. Avoids duplicating totals in the client.

**Alternatives considered**:
- Redesign DTO with explicit `links[]`: more rigid, heavier contract change for little gain.
- Third-party Sankey suite: heavier dependency for a layout fix.

## 2. Multi-month income vs expense bars

**Decision**: New server endpoint returns an ordered series of `{ yearMonth, incomeTotalMinor, expenseTotalMinor }` for a window (default 6 UTC months ending at selected/current month). Client renders two bars per month from those integers (display formatting only). The plot shows faint **horizontal** money guides at round amounts below the peak, each labeled once; it does **not** caption the full-height amount and does **not** draw vertical lines between months (FR-027).

**Rationale**: Same bucketing and exclusions as Sankey (income/expense only; exclude settlement and transfer). One calculation path.

**Alternatives considered**:
- Client aggregates from full transaction list: risks drift and large payloads.
- Include opening-balance deltas in bars: out of scope; bars are cashflow, not balance.
- Stating the full-height amount (axis top label and/or legend caption) or adding vertical month lines: rejected — FR-027 is horizontal amount guides only.

## 3. Account opening balance & current balance

**Decision**: Add `Account.openingBalanceMinor` (`BIGINT`, default `0`, may be negative). Current balance is **derived** on the server (not stored):

`opening + income + settlement_in + transfer_in − expense − settlement_out − transfer_out` (voided excluded).

Settlement legs: both posted as `type=settlement` with `amountMinor > 0`; **outflow** when linked `SettlementTransfer.fromUserId === tx.userId`, **inflow** when `toUserId === tx.userId`. Transfers are voided by setting `voidedAt` on the single row (FR-024).

Dashboard balances are **live all-time** and ignore the month picker. Enrich account list / dedicated balances DTO with `currentBalanceMinor` and optional `totalBalanceMinor` (sum across user’s accounts; same personal currency).

**Rationale**: Matches clarifications; derived balance avoids dual-write drift; negative opening supported without liability account types.

**Alternatives considered**:
- Mutable stored `currentBalance` updated on each write: faster reads, easy to desync.
- As-of-month balances: clarified out of scope for v1.

## 4. Transfers between own accounts

**Decision**: Add `TransactionType.transfer` with `transferToAccountId` (destination). `accountId` is the source. `categoryId` nullable for transfers. Amount `> 0`. Create/void as one ledger row (listed once). Balance engine treats source −T / dest +T. Cashflow Sankey and trend bars **exclude** `transfer` (and continue to exclude `settlement`).

**Rationale**: Single row keeps history simple; explicit type prevents accidental inclusion in income/expense aggregates; same-currency enforced via user’s locked personal currency / account currencies.

**Alternatives considered**:
- Two mirrored legs + group id: clearer double-entry, more list noise and void coupling.
- Separate `AccountTransfer` table: cleaner isolation, but duplicates list/merge logic with transactions.

## 5. Household dashboard & who-owes-whom

**Decision**: Household dashboard page + APIs for household-scoped cashflow (same DTO shape, filter `householdId` + member authz) and multi-month trends. Who-owes-whom uses the existing settlement calculation path in **preview mode** (no persist) for the selected UTC month, returning pairwise obligations + settlement status (`live` / `active` / `stale` from existing settlement rows).

**Rationale**: Spec requires live preview especially for current month; reuse avoids a second money algorithm (constitution V/II).

**Alternatives considered**:
- Persist preview settlements: pollutes ledger.
- Net-only display without pairwise: less actionable for “who owes whom”.

## 6. Invite any email + 7-day link

**Decision**: Extend `HouseholdInvite` with `inviteeEmail`, optional `inviteeUserId` (null until a matching user exists), `tokenHash`, `expiresAt` (default now+7d), `emailLastStatus`. Create invite without requiring a pre-existing user. Send email via SMTP adapter containing `/invites/{rawToken}` link. Accept flow: authenticate via OIDC → bind email → validate token not expired → existing accept+split transaction. Raw token shown once in email only; store hash (SHA-256).

**Rationale**: Spec + security (unguessable, fail closed). OIDC-only login unchanged.

**Alternatives considered**:
- Magic-link passwordless login: violates OIDC-only constraint.
- Keep “existing users only”: fails FR-009.

## 7. Outbound email transport

**Decision**: Thin `src/server/mail` adapter using `nodemailer` with `SMTP_URL` or host/port/user/pass env vars; in development, if unset, log message to console and mark delivery status `logged`. No vendor lock in domain layer.

**Rationale**: Spec leaves vendor to planning; SMTP is portable for self-host and tests.

**Alternatives considered**:
- Resend/SendGrid SDK only: fine later behind same adapter interface.
- Queue worker: premature for v1 volume.

## 8. Recurring transactions

**Decision**: `RecurringDefinition` (kind income|expense, amount, account, category, optional household + split override, `dayOfMonth` 1–31, `active`, owner userId) with no end date. `RecurringOccurrence` unique on `(definitionId, yearMonth)` for idempotency. Schedule rule: monthly on `dayOfMonth`; if day missing in month, use last UTC calendar day. **FR-025**: on create/activate, if current month’s occurrence date is already before today (UTC), skip that month (first occurrence next month)—no mid-month catch-up for the first period. **FR-026**: if already active on the occurrence date, later runs catch up missing months (idempotent; e.g. current + previous UTC month). Generation trigger: on authenticated dashboard/recurring list access (and optional explicit “run due” for tests). Disable/delete stops future generation.

**Rationale**: Clarifications (income+expense, indefinite); on-request generation avoids requiring a separate worker in v1 while staying timely within a day of use.

**Alternatives considered**:
- Cron-only worker: better for unused accounts, more ops for v1.
- End date / count: clarified out of scope.

## 9. Household indicator on personal history

**Decision**: Ensure transaction list DTO exposes `householdId` (already in 001 schema) and UI shows a shared/household badge when non-null; settlement rows with household linkage also badged.

**Rationale**: Minimal API change; primarily UI.

## 10. Testing strategy

**Decision**: Extend 001 suites:
- Unit: `computeAccountBalance`, transfer net-zero, day-of-month mapping (31→28/29/30), leftover arithmetic unchanged.
- Integration: opening balance CRUD, transfer authz, invite token expiry, recurring idempotency, household dashboard authz.
- Contract: new/changed OpenAPI paths.
- E2E smoke: balances on dashboard; household who-owes preview; invite link reject when expired (API-level acceptable if e2e mail hard).

**Rationale**: Constitution IV for money/authz paths.
