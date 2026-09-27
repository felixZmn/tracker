# Implementation Plan: Household Expense and Income List

**Branch**: `018-household-expense-list` | **Date**: 2026-09-27 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/018-household-expense-list/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Show a month-scoped transaction list on the household dashboard, after who-owes-whom. Rows are the same non-voided household incomes and expenses the household cashflow overview already sums: every member’s rows, including former members’ historical ones, and nothing else (no personal-only rows, other households, transfers, or settlement entries). Reuse the personal transaction list presentation, with a household variant that drops the redundant “Shared” badge and says “Recorded for you” only when the viewer is the owner. Edits keep today’s shared-list permission check and the existing transaction update/delete endpoints. Saving or voiding from this list refetches the household dashboard so the list and the cashflow totals stay equal.

## Technical Context

**Language/Version**: TypeScript / Node.js >=26.8.1 (existing app)

**Primary Dependencies**: Next.js 16 (App Router), React 19, Prisma, Auth.js (OIDC), Zod, Vitest (existing); no new packages

**Storage**: PostgreSQL via Prisma — **no new models**. Read non-voided `Transaction` rows with `householdId` set and `type` in `income` | `expense`. Existing index `@@index([householdId, effectiveAt])`.

**Testing**: Vitest unit (`tests/unit/dashboard-layout.test.ts` — list after who-owes-whom, still no account balances) + integration `tests/integration/household-transaction-list.test.ts` (all members’ rows, personal/transfer/settlement/other-household exclusion, former-member history visible to current members, non-member 403, exact amount strings, list sums equal household cashflow totals, order) + OpenAPI smoke for the 018 contract

**Target Platform**: Web application (browser); same deployment as Tracker

**Project Type**: Web application (Next.js full-stack at repo root)

**Performance Goals**: One extra month-scoped query in parallel with the existing household dashboard requests; return the full month (no page cap)

**Constraints**: Integer minor units as decimal strings on the wire; bigint in services; OIDC session; `requireHouseholdMember` plus `getHouseholdForMember`; UTC `YYYY-MM` via `utcMonthRange`; no float money; no new mutate permission

**Scale/Scope**: One household read endpoint, one shared ledger filter used by cashflow and the list, household variant of `TransactionList`, dashboard refetch after edit. No Prisma migration.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — List is behind `requireHouseholdMember`. A signed-out caller gets 401 from `requireUser`. A signed-in pending invitee, former member, or other non-member gets 403. Service repeats `getHouseholdForMember`. Query is `householdId` + income/expense only, so co-members’ personal-only ledgers are not returned. Response attribution is owner, recorder, and last editor — the same fields the personal list already shows. No account names in the row. Mutations stay on existing `PATCH`/`DELETE` and `assertCanSharedListMutate`.
- **II. Mathematical Correctness**: PASS — Amounts stay `BIGINT` / decimal strings via `serializeTransaction` / `moneyToString`. No conversion and no extra rounding. The list and `getHouseholdCashflowOverview` share one where-clause for the month, so income and expense sums of listed `amountMinor` equal that overview’s totals.
- **III. Expense Data Integrity**: PASS — Read path does not write. Edit/void uses existing transaction services (staleness marking unchanged). Voided rows stay excluded. Former members’ historical household rows remain readable by current members and are not rewritten.
- **IV. Verified Behavior**: PASS — Integration tests assert exact minor-unit strings, cashflow reconciliation, scope exclusions, identical rows for two members, and 403 for a non-member. Layout test asserts the list sits after who-owes-whom.
- **V. Simplicity**: PASS — No new permission model, no pagination, no second month control, no list total field. One filter shared with household cashflow. One list component with a household variant. Dashboard refetch is a counter on the existing fetch, not a new client store.

Post-design re-check: still PASS — see [research.md](./research.md), [data-model.md](./data-model.md), [contracts/openapi.yaml](./contracts/openapi.yaml), [quickstart.md](./quickstart.md).

## Project Structure

### Documentation (this feature)

```text
specs/018-household-expense-list/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── openapi.yaml
└── tasks.md             # /speckit-tasks — not created here
```

### Source Code (repository root)

```text
src/server/services/
├── household-cashflow-service.ts  # shared month-ledger where; listHouseholdTransactions
└── transaction-service.ts         # unchanged personal list + existing mutate gate

src/components/
├── EditTransactionDialog.tsx      # TransactionList household variant; onMutated after save/void
└── HouseholdDashboardView.tsx     # fetch list with the other panels; render it last

app/(app)/households/[householdId]/dashboard/page.tsx
                                   # pass viewerUserId into the view
app/api/v1/households/[householdId]/dashboard/transactions/route.ts

tests/unit/dashboard-layout.test.ts
tests/integration/household-transaction-list.test.ts
tests/contract/openapi-smoke.test.ts   # CRITICAL_018 strings
```

**Structure Decision**: Single Next.js app at repo root. The list is a member-gated read of existing transactions plus a presentation variant. Household dashboard data stays client-fetched; this list joins that same request batch.

## Complexity Tracking

> No constitution violations requiring justification.
