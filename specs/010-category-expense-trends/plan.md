# Implementation Plan: Category Expense Trends

**Branch**: `010-category-expense-trends` | **Date**: 2026-08-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/010-category-expense-trends/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Add an **expenses-by-category** bar chart on personal and household dashboards: same 6 UTC-month window as income vs expenses, one selectable ordinary expense category, independent bar scale (selected category’s peak). Return all in-window category series in one DTO so switching category is client-local (page month unchanged). Reorder cashflow diagrams to **Sankey → income vs expenses → category expenses**. Personal balances stay above that stack; household who-owes-whom stays below. Ordinary expenses only (`type=expense`); no transfers, no settlement legs. Group by category **name** (Uncategorized fallback) so the selected month’s bar matches the Sankey expense node. No schema change.

## Technical Context

**Language/Version**: TypeScript 5.x / Node.js 22 LTS (existing app)

**Primary Dependencies**: Next.js 15 (App Router), Prisma, Auth.js (OIDC), Zod, Vitest (existing); no new packages

**Storage**: PostgreSQL via Prisma — **no new models**; query non-voided `Transaction` where `type=expense` plus `category.name`

**Testing**: Vitest unit (`tests/unit/category-trends.test.ts` aggregation, default pick, zeros, 2:1 height ratio; `tests/unit/dashboard-layout.test.ts` diagram order and no month control on the category chart) + integration `category-trends.test.ts` (personal sums, Sankey match, settlements/transfers excluded, full household payment, UTC window, cross-user read denial, owner series omit another user’s personal expenses) + `household-category-trends.test.ts` (member-only, name merge, household scope) + OpenAPI smoke for 010 contract

**Target Platform**: Web application (browser); same deployment as Tracker

**Project Type**: Web application (Next.js full-stack at repo root)

**Performance Goals**: One extra window-scoped expense query (same date range as existing trends, `type=expense` only); typical 6 months still interactive; category switch has no extra round-trip

**Constraints**: Integer minor units as decimal strings on the wire; bigint in services; CSS bar height may use Number only for a 0–1 ratio (same as `IncomeExpenseBars`); OIDC session; personal `userId` scope; household member gate; UTC `YYYY-MM`; no float money totals

**Scale/Scope**: New personal + household category-trend APIs; shared domain aggregator; `CategoryExpenseBars` + dashboard layout split; tests/docs. No Prisma migration. Income vs expenses semantics unchanged.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — Personal category trends on existing owner-only dashboard session. Household category trends behind `requireHouseholdMember`. Response contains only the caller’s personal expenses or that household’s scoped expenses. No secrets in query strings beyond `endMonth`/`months` (same as trends).
- **II. Mathematical Correctness**: PASS — Amounts stay `BIGINT` / decimal strings. Monthly category total = sum of included expense `amountMinor`. Default category uses exact bigint compare, ties by name. Bar **values** never float; height ratio is display-only. CR-003: selected month’s series amount equals Sankey expense node with the same label.
- **III. Expense Data Integrity**: PASS — Read-only aggregation; no ledger mutations. Voided rows omitted. Full household payments not rewritten. Settlements and transfers excluded from this chart.
- **IV. Verified Behavior**: PASS — Plan requires exact unit/integration assertions for category sums, default pick, Sankey match, settlement/transfer exclusion, household name merge, authz (including SR-003 owner-only series), 2:1 height ratio, and source-order layout tests (FR-007).
- **V. Simplicity**: PASS — One payload of all in-window series (no per-category fetch); one pure aggregator shared by personal and household; one bar component; reuse trends month window and existing bar markup pattern. No stacked multi-series, no URL-persisted category, no schema.

Post-design re-check: still PASS — see [research.md](./research.md), [data-model.md](./data-model.md), [contracts/openapi.yaml](./contracts/openapi.yaml), [quickstart.md](./quickstart.md).

## Project Structure

### Documentation (this feature)

```text
specs/010-category-expense-trends/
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
└── category-trends.ts             # NEW: aggregate by name, default pick, height ratio, resolveSelectedCategory

src/server/services/
├── trend-service.ts               # export month window; add getPersonalCategoryTrends
└── household-cashflow-service.ts  # add getHouseholdCategoryTrends (expense only)

src/components/
├── CategoryExpenseBars.tsx        # NEW: selector + one bar/month, independent scale
├── DashboardExtras.tsx            # balances + transfer only (remove income vs expenses)
├── DashboardTrendCharts.tsx       # NEW: fetch trends + category-trends; bars then category
├── HouseholdDashboardView.tsx     # Sankey, income vs expenses, category, who-owes-whom
└── IncomeExpenseBars.tsx          # unchanged two-bar UI

app/(app)/dashboard/page.tsx       # month, extras, Sankey, DashboardTrendCharts, transactions
app/api/v1/dashboard/category-trends/route.ts
app/api/v1/households/[householdId]/dashboard/category-trends/route.ts

tests/unit/
├── category-trends.test.ts        # aggregator, default, zeros, uncategorized, 2:1 ratio
└── dashboard-layout.test.ts       # FR-007/FR-008/SC-003/SC-004 source order

tests/integration/
├── category-trends.test.ts        # personal authz, sums, Sankey match, exclude settlement/transfer
└── household-category-trends.test.ts

tests/contract/
└── openapi-smoke.test.ts          # CRITICAL_010 strings from 010 openapi.yaml
```

**Structure Decision**: Single Next.js app at repo root. Feature is a derived read model plus dashboard layout. Shared aggregator stays in domain; services only query and authorize.

## Complexity Tracking

> No constitution violations requiring justification.
