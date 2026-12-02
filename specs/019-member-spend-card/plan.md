# Implementation Plan: Spend by Member

**Branch**: `019-member-spend-card` | **Date**: 2026-12-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/019-member-spend-card/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Add a **Spent by member** card on the household dashboard, after expenses by category and before who-owes-whom. For the month already selected, each line is the sum of non-voided household expenses that belong to that person (`Transaction.userId`), not their split share and not the recorder. Every current member appears, including at zero. A former member appears only when that sum is not zero. The card total equals the household cashflow expense total for the same month. One new member-gated read; no Prisma migration and no new write path.

## Technical Context

**Language/Version**: TypeScript / Node.js >=26.8.1 (existing app)

**Primary Dependencies**: Next.js 16 (App Router), React 19, Prisma, Auth.js (OIDC), Zod, Vitest (existing); no new packages

**Storage**: PostgreSQL via Prisma — **no new models**. Read non-voided `Transaction` rows with `householdId` set and `type` `expense`, plus active `HouseholdMembership` rows and `User` display name / email. Existing index `@@index([householdId, effectiveAt])`.

**Testing**: Vitest unit (`tests/unit/dashboard-layout.test.ts` — card after category bars and before who-owes-whom, state cleared before fetch, still no account balances) + integration `tests/integration/household-spend-by-member.test.ts` (owner sums, zero current member, proxy owner, split does not divide, personal/income/transfer/settlement/other-household exclusion, voided excluded, former member included only when non-zero, pending invitee absent, non-member 403, identical payload for two members, sort, `totalMinor` equals cashflow `expenseTotalMinor`) + OpenAPI smoke for the 019 contract

**Target Platform**: Web application (browser); same deployment as Tracker

**Project Type**: Web application (Next.js full-stack at repo root)

**Performance Goals**: One extra month-scoped expense query, one active-member query, and a small user lookup for former payers, in parallel with the existing household dashboard requests. No page cap.

**Constraints**: Integer minor units as decimal strings on the wire; bigint sums in the service; OIDC session; `requireHouseholdMember` plus `getHouseholdForMember`; UTC `YYYY-MM` via `utcMonthRange`; no float money; client displays `totalMinor` and does not re-sum; no split or settlement changes

**Scale/Scope**: One household read endpoint, one card component, one fetch added to the existing dashboard batch. No Prisma migration.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — Card is behind `requireHouseholdMember`. A signed-out caller gets 401 from `requireUser`. A signed-in pending invitee, former member, or other non-member gets 403. Service repeats `getHouseholdForMember`. Query is `householdId` + expense only, so co-members’ personal-only ledgers, income, transfers, and settlement rows are not returned. Response identity is `userId` plus `householdMemberLabel` (display name, else email, else “Member”). No account names. No mutation.
- **II. Mathematical Correctness**: PASS — Sums use `bigint` on `amountMinor`. Strings via `moneyToString`. No conversion and no extra rounding. Lines and `totalMinor` are the expense half of `householdMonthLedgerWhere`, so `totalMinor` equals `getHouseholdCashflowOverview`’s `expenseTotalMinor`. The full expense stays on `userId`; split shares are not applied. The client renders the strings with `formatMoneyDisplay` and does not add them.
- **III. Expense Data Integrity**: PASS — Read path does not write. Void, edit, and membership changes stay on existing services. The next read rebuilds lines from current rows. Former members’ historical household expenses remain in the sum for current viewers and are not rewritten.
- **IV. Verified Behavior**: PASS — Integration tests assert exact minor-unit strings, cashflow reconciliation, full-amount attribution under a split and under proxy, scope exclusions, zero current members, former-member inclusion, identical payloads for two members, and 403 for a non-member. Layout test asserts placement and stale-state clearing.
- **V. Simplicity**: PASS — No new permission, no pagination, no second month control, no per-person categories, no client-side total. One expense filter shared with household cashflow. One card. Dashboard refetch reuses the existing `reloadToken`.

Post-design re-check: still PASS — see [research.md](./research.md), [data-model.md](./data-model.md), [contracts/openapi.yaml](./contracts/openapi.yaml), [contracts/spend-by-member-ui.md](./contracts/spend-by-member-ui.md), [quickstart.md](./quickstart.md).

## Project Structure

### Documentation (this feature)

```text
specs/019-member-spend-card/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── openapi.yaml
│   └── spend-by-member-ui.md
└── tasks.md             # /speckit-tasks — not created here
```

### Source Code (repository root)

```text
src/server/services/
├── household-cashflow-service.ts  # expense half of householdMonthLedgerWhere; getHouseholdSpendByMember
└── household-service.ts           # existing householdMemberLabel and getHouseholdForMember

src/components/
├── SpendByMemberCard.tsx          # heading, ordered lines, total
└── HouseholdDashboardView.tsx     # fetch with the other panels; render after category bars

app/api/v1/households/[householdId]/dashboard/spend-by-member/route.ts

tests/unit/dashboard-layout.test.ts
tests/integration/household-spend-by-member.test.ts
tests/contract/openapi-smoke.test.ts   # CRITICAL_019 strings
```

**Structure Decision**: Single Next.js app at repo root. The card is a member-gated read of existing expenses plus current membership, rendered on the household dashboard the page already loads. No new package and no migration.

## Complexity Tracking

No constitution violations. The card is one read and one summary panel. It does not add a permission, a currency rule, or a second split calculation.
