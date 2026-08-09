# Implementation Plan: Sankey Shortfall on the Left

**Branch**: `003-sankey-shortfall-left` | **Date**: 2026-08-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/003-sankey-shortfall-left/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Adjust the personal and household cashflow Sankey so that when expenses exceed incomes, **shortfall** appears on the **left** as a source into the middle Cashflow hub (with incomes), while **leftover** remains on the **right**. Server cashflow DTOs stay unchanged (`leftoverMinor` negative = shortfall); only the pure layout model and Sankey label anchoring need updates, plus unit tests that currently assert shortfall on the right.

## Technical Context

**Language/Version**: TypeScript 5.x / Node.js 22 LTS (unchanged)

**Primary Dependencies**: Next.js 15 (App Router), React 19, d3-sankey, Vitest (unchanged); no new packages

**Storage**: N/A — no schema or API DTO changes; cashflow aggregation already returns signed `leftoverMinor`

**Testing**: Vitest unit tests for `buildSankeyModel` (shortfall side/links, leftover unchanged, break-even, expenses-only); optional smoke if e2e covers Sankey labels

**Target Platform**: Responsive web (unchanged)

**Project Type**: Web application (fullstack Next.js at repo root)

**Performance Goals**: Layout rebuild remains synchronous and trivial for typical category counts (&lt;50 nodes)

**Constraints**: Integer minor units for amounts; no float money math; personal + household share the same layout helper; shortfall stacked after income nodes (symmetric with leftover after expenses)

**Scale/Scope**: Layout-only UX fix; no invites, balances, recurring, or dashboard API scope

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — no new endpoints or data exposure; existing dashboard authz unchanged.
- **II. Mathematical Correctness**: PASS — shortfall/leftover remain exact from signed `leftoverMinor`; hub conservation: shortfall month links sum incomes + shortfall → hub → expenses; leftover month hub → expenses + leftover.
- **III. Expense Data Integrity**: PASS — no ledger mutations.
- **IV. Verified Behavior**: PASS — unit tests update/assert left shortfall, right leftover, break-even omission, expenses-only shortfall.
- **V. Simplicity**: PASS — change `src/lib/sankey-layout.ts` + `CashflowSankey` label side rules; Complexity Tracking empty.

Post-design re-check: still PASS — see [research.md](./research.md), [data-model.md](./data-model.md), [contracts/sankey-layout.md](./contracts/sankey-layout.md).

## Project Structure

### Documentation (this feature)

```text
specs/003-sankey-shortfall-left/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── sankey-layout.md
└── tasks.md             # /speckit-tasks — not created here
```

### Source Code (repository root)

```text
src/
├── lib/sankey-layout.ts          # shortfall → left source; leftover → right destination
└── components/CashflowSankey.tsx # label anchor/x by node.side (or kind shortfall as left)

tests/unit/sankey-layout.test.ts  # flip shortfall assertions; add conservation cases

app/(app)/dashboard/              # consumes layout (no API change)
app/(app)/households/[id]/       # same CashflowSankey component
```

**Structure Decision**: Keep the single shared layout helper used by both dashboards. No API or Prisma work. UI label placement must key off `side === "left"` (or include `shortfall`) so shortfall labels are end-anchored like incomes.

## Complexity Tracking

> No constitution violations requiring justification.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |
