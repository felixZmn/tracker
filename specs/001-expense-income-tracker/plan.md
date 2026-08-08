# Implementation Plan: Expense & Income Tracker

**Branch**: `001-expense-income-tracker` | **Date**: 2026-08-08 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-expense-income-tracker/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Build a secure OIDC-only web app for personal and household cashflow: globally reachable Add Transaction dialog, monthly Sankey dashboard (incomes → cashflow → expenses + leftover), historized household split ratios with per-transaction overrides, and re-settlable month-end pairwise settlements that post to personal ledgers. Server-side integer minor-unit arithmetic is the sole source of truth for money math; UI renders server-computed totals.

## Technical Context

**Language/Version**: TypeScript 5.x / Node.js 22 LTS

**Primary Dependencies**: Next.js 15 (App Router), React 19, Auth.js (NextAuth v5) OIDC, Prisma, Zod, Tailwind CSS, d3-sankey

**Storage**: PostgreSQL 16 (amounts as `BIGINT` minor units + ISO currency codes)

**Testing**: Vitest (unit + DB integration), Playwright (e2e smoke), OpenAPI contract checks

**Target Platform**: Responsive web (desktop + mobile browsers); Linux container-friendly deploy

**Project Type**: Web application (fullstack Next.js)

**Performance Goals**: Dashboard and add-transaction interactions feel interactive for a single user’s month of data (&lt;500 transactions/month typical); settlement compute for small households (&lt;10 members) completes within a normal request budget

**Constraints**: OIDC-only auth; no currency conversion; no float money; all authz and money math on server; UTC month boundaries; settlement posts to default/oldest account; Apple-inspired visual language without trademark imitation; XSS-safe input handling at trust boundaries

**Scale/Scope**: Personal finance for individuals and small households (couples/small groups); v1 single region, single app instance + managed Postgres is sufficient

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Tracker constitution gates (see `.specify/memory/constitution.md`):

- **I. Security First**: PASS — OIDC-only via Auth.js; HTTP-only session cookies; owner and household-member authz on every API path; household sharing is explicit membership after invite accept.
- **II. Mathematical Correctness**: PASS — `BIGINT` minor units; server-only split/settlement engine; documented remainder rule; Sankey totals from server DTO; pairwise obligations net to zero.
- **III. Expense Data Integrity**: PASS — durable transaction ids; DB transactions for settle/re-settle and invite accept; settlement staleness on edit/delete; leave blocked while unsettled months remain.
- **IV. Verified Behavior**: PASS — unit tests for exact money math; integration tests for authz and settlement ledger effects; e2e smoke for core flows (see research.md §11).
- **V. Simplicity**: PASS — single Next.js app (no premature service split); one server calculation path; Complexity Tracking empty (no gate violations).

Post-design re-check: still PASS — data model and OpenAPI keep money fields as integers; settlement and invite flows are transactional; UTC months; settlement account resolution defined; no client-trusted totals. Analyze MEDIUM+ gaps remediated 2026-08-08.

## Project Structure

### Documentation (this feature)

```text
specs/001-expense-income-tracker/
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
app/                        # Next.js App Router (pages + route handlers)
├── (auth)/                 # sign-in / OIDC callbacks
├── (app)/                  # authenticated shell: dashboard, households, etc.
│   ├── dashboard/
│   ├── households/
│   └── settings/
├── api/auth/[...nextauth]/
└── api/v1/                 # JSON REST (see contracts/openapi.yaml)

src/
├── components/             # UI (AddTransactionDialog, Sankey, profile menu)
├── server/
│   ├── auth/               # session helpers, authz guards
│   ├── domain/             # money, split, settlement pure functions
│   ├── db/                 # Prisma client
│   └── services/           # use-cases (transactions, households, settle)
├── lib/                    # shared zod schemas, formatting (display only)
└── styles/

prisma/
├── schema.prisma
└── migrations/

tests/
├── unit/                   # money/split/settlement exactness
├── integration/            # API authz + DB transactions
├── contract/               # OpenAPI response checks
└── e2e/                    # Playwright

docker-compose.yml          # PostgreSQL (+ optional OIDC test IdP)
```

**Structure Decision**: Fullstack Next.js at repo root (not separate `frontend/` + `backend/`) to keep a single authn/authz and money-math path. UI lives under `app/` + `src/components/`; domain logic under `src/server/domain` and `src/server/services` so it can be unit-tested without the browser.

## Complexity Tracking

> No constitution violations requiring justification.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |
