# Implementation Plan: Dashboard, Household Overview & Recurring Transactions

**Branch**: `002-dashboard-household-recurring` | **Date**: 2026-08-08 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-dashboard-household-recurring/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Extend the existing Tracker app so personal and household dashboards show correct cashflow visuals (Sankey incomes→total→expenses with readable labels; multi-month income/expense bars), live account balances from opening balances plus ledger movements including same-user transfers, household who-owes-whom previews, email invites to any address with 7-day token links, and monthly recurring income/expense generation (personal and household). All money math and authz remain server-side on integer minor units; UI renders server DTOs only.

## Technical Context

**Language/Version**: TypeScript 5.x / Node.js 22 LTS (unchanged)

**Primary Dependencies**: Next.js 15 (App Router), React 19, Auth.js OIDC, Prisma, Zod, Tailwind, d3-sankey; add SMTP mailer (`nodemailer` or equivalent) for invite email; optional lightweight bar chart (SVG/CSS or small chart lib—no float money in chart math)

**Storage**: PostgreSQL 16 via Prisma — extend `Account`, `Transaction`, `HouseholdInvite`; add recurring + occurrence tables; amounts remain `BIGINT` minor units

**Testing**: Vitest unit/integration/contract + Playwright smoke (extend existing suites for balances, transfers, invites, recurring, household dashboard)

**Target Platform**: Responsive web; Linux container-friendly deploy (unchanged)

**Project Type**: Web application (fullstack Next.js at repo root)

**Performance Goals**: Personal/household month overview and balance list interactive for typical personal volume (&lt;500 txs/month, &lt;20 accounts); recurring catch-up for a user completes within a normal authenticated request budget; invite email send is best-effort async-or-await without blocking authz decisions

**Constraints**: OIDC-only login; no currency conversion; no float money; UTC months; balances live all-time (ignore month picker); transfers same personal currency only; invite tokens unguessable and expiry-enforced; recurring v1 = monthly calendar day only, indefinite until disable/delete

**Scale/Scope**: Same as 001 (individuals + small households); feature adds dashboard UX, invite email, transfers, opening balances, recurring—not multi-region or FX

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — invite tokens hashed at rest, single-household scoped, fail closed on expiry/invalid; household dashboard/who-owes/recurring gated to active members; email never carries session/OIDC secrets; transfer/account mutations owner-only.
- **II. Mathematical Correctness**: PASS — opening balances and current balances in integer minor units; FR-021/CR-005/CR-006 formulas server-only; transfers net zero across accounts; Sankey/bars exclude transfers; who-owes-whom reuses settlement integer path.
- **III. Expense Data Integrity**: PASS — transfers and recurring posts are durable ledger rows with void rules; invite accept remains transactional with membership/split; recurring occurrence keys prevent duplicate posts.
- **IV. Verified Behavior**: PASS — unit tests for balance/transfer/recurring day-mapping; integration for invite token/email-any/authz; contract tests for new OpenAPI paths; e2e smoke for dashboard balances + household overview.
- **V. Simplicity**: PASS — extend existing Next.js/Prisma services; one cashflow/balance calculation path; no new microservice; Complexity Tracking empty.

Post-design re-check: still PASS — see [data-model.md](./data-model.md) and [contracts/openapi.yaml](./contracts/openapi.yaml); mail transport is a thin adapter; recurring generation is idempotent and server-triggered.

## Project Structure

### Documentation (this feature)

```text
specs/002-dashboard-household-recurring/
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
app/
├── (app)/
│   ├── dashboard/              # personal: Sankey fix, bars, balances, household badge
│   ├── households/[id]/       # household dashboard + who-owes-whom
│   ├── invites/[token]/       # accept landing for email invite links
│   └── settings/               # accounts opening balance; recurring management
├── api/v1/
│   ├── accounts/
│   ├── transfers/
│   ├── dashboard/              # cashflow, trends, balances
│   ├── households/[id]/dashboard/
│   ├── households/[id]/invites/
│   ├── invites/
│   └── recurring/

src/
├── components/                 # CashflowSankey, IncomeExpenseBars, AccountBalanceList, TransferDialog, RecurringSettings, WhoOwesWhomPanel
├── server/
│   ├── domain/                 # balance.ts, recurring-schedule.ts (pure)
│   ├── services/               # balance, transfer, invite (email+token), recurring, household-dashboard
│   └── mail/                   # SMTP adapter (dev console fallback)
└── lib/schemas.ts              # shared Zod (extend existing file)

prisma/schema.prisma            # migrations for opening balance, transfer, invite token, recurring
tests/{unit,integration,contract,e2e}/
```

**Structure Decision**: Continue fullstack Next.js at repo root from 001. New behavior lands in existing `src/server/services` + domain pure functions, with thin Route Handlers under `app/api/v1`. No frontend/backend split. Component/file names above match `tasks.md`.

**Household chart note**: Household Sankey/trends aggregate by category name across members; months with no household incomes show empty left side + shortfall as needed.

**Invite migration note**: See data-model.md — backfill emails, cancel unusable pending rows, token accept primary for new invites.

## Complexity Tracking

> No constitution violations requiring justification.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |
