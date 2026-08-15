# Implementation Plan: Personal Sankey Settlements

**Branch**: `009-sankey-settlements` | **Date**: 2026-08-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/009-sankey-settlements/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Include non-voided personal **settlement** ledger rows in the signed-in user’s monthly cashflow and multi-month bars. Received legs are income (left Sankey nodes, labeled per household); paid legs are expense (right). Ordinary household payments stay at full amount (100 grocery + 50 received, not a rewritten 50 share). `leftoverMinor` remains `incomeTotal − expenseTotal`. Personal bars stay two totals. Household cashflow/trends stay income/expense only. No schema change; reuse `SettlementTransfer` direction (same as balances). UI (`CashflowSankey`, `IncomeExpenseBars`) already consumes those DTOs.

## Technical Context

**Language/Version**: TypeScript 5.x / Node.js 22 LTS (existing app)

**Primary Dependencies**: Next.js 15 (App Router), Prisma, Auth.js (OIDC), Zod, Vitest (existing); no new packages

**Storage**: PostgreSQL via Prisma — **no new models**; query `Transaction` + `settlementTransfer` + `household.name`

**Testing**: Vitest unit (`tests/unit/cashflow.test.ts`, `tests/unit/cashflow-totals.test.ts`, `tests/unit/sankey-layout.test.ts`) + integration `cashflow-settlements.test.ts` (nodes, leftover, transfers, other UTC month, 1 minor unit, authz) + `trends.test.ts` (bar totals + cross-user) + `household-cashflow.test.ts` (no settlement nodes) + OpenAPI smoke for 009 contract

**Target Platform**: Web application (browser); same deployment as Tracker

**Project Type**: Web application (Next.js full-stack at repo root)

**Performance Goals**: One extra include (`settlementTransfer`, `household`) on the existing month-scoped personal query; typical month still interactive

**Constraints**: Integer minor units only; leftover math on server; OIDC session; personal data scoped to `userId`; household APIs must not gain settlement legs; transfers excluded; UTC `YYYY-MM`

**Scale/Scope**: Personal `getCashflowOverview` + `getPersonalTrends` (+ tiny domain helper); contract/docs; tests. No Prisma migration; no household service change; no new UI components. `CashflowSankey.tsx` may get a one-line empty-state fix if a settlement-only month is treated as empty (totals/nodes already non-zero); not a new chart.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — Personal cashflow/trends remain owner-only (existing dashboard routes). Household names used as labels come from the user’s own transaction relations, not a roster of other members’ amounts. Household dashboards stay member-gated and must not leak personal settlement legs.
- **II. Mathematical Correctness**: PASS — Amounts stay `BIGINT` minor units. Direction from `fromUserId`/`toUserId`. Totals: income = ordinary income + received; expense = ordinary expense + paid; leftover = income − expense (exact). Sankey conservation unchanged (003). Bars use the same month totals (CR-006). No float money.
- **III. Expense Data Integrity**: PASS — Read-only aggregation; no ledger mutations. Voided rows omitted; stale non-voided included. Full household payments not rewritten.
- **IV. Verified Behavior**: PASS — Plan requires exact unit/integration assertions for 100+50 leftover, per-household nodes, voided omit, household endpoints unchanged, trends matching cashflow.
- **V. Simplicity**: PASS — Same DTO shape; no new node kinds or bar series; one classifier shared with balance semantics; UI unchanged except a possible one-line empty-state fix in `CashflowSankey.tsx`.

Post-design re-check: still PASS — see [research.md](./research.md), [data-model.md](./data-model.md), [contracts/openapi.yaml](./contracts/openapi.yaml), [quickstart.md](./quickstart.md).

## Project Structure

### Documentation (this feature)

```text
specs/009-sankey-settlements/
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
src/server/domain/
└── cashflow.ts                    # NEW: settlement direction + optional pure totals helper

src/server/services/
├── cashflow-service.ts            # include settlement; per-household income/expense nodes
├── trend-service.ts               # getPersonalTrends include settlement in month totals
└── household-cashflow-service.ts  # unchanged (regression tests only)

src/lib/sankey-layout.ts           # unchanged if settlements arrive as incomes/expenses
src/components/CashflowSankey.tsx  # leftover figure unchanged; empty-state only if settlement-only month is treated as empty
src/components/IncomeExpenseBars.tsx  # unchanged two-bar UI

app/api/v1/dashboard/cashflow/route.ts   # existing; semantics from service
app/api/v1/dashboard/trends/route.ts     # existing; semantics from service

tests/unit/
├── cashflow.test.ts               # classifySettlementDirection + labels (incl. 1 minor unit)
├── cashflow-totals.test.ts        # computePersonalCashflowTotals leftover identity
└── sankey-layout.test.ts          # leftover/shortfall with settlement labels; 1 minor unit node

tests/integration/
├── cashflow.test.ts               # existing ordinary-month totals (keep)
├── cashflow-settlements.test.ts   # personal settlement nodes, leftover, transfers, UTC month, authz
├── trends.test.ts                 # personal bars totals + cross-user
└── household-cashflow.test.ts     # household cashflow/trends exclude settlements

tests/contract/
└── openapi-smoke.test.ts          # CRITICAL_009 strings from 009 openapi.yaml
```

**Structure Decision**: Single Next.js app at repo root. Feature is aggregation semantics on existing personal dashboard APIs. Shared Sankey helper stays presentation-only.

## Complexity Tracking

> No constitution violations requiring justification.
