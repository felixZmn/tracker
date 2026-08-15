# Implementation Plan: Household Settle View UX

**Branch**: `011-settle-view-ux` | **Date**: 2026-08-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/011-settle-view-ux/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Rebuild **Settle household** as a readable month view: same `?month=` control as dashboards, plain-language status (**not settled yet** / **settled** / **out of date**), full who-owes-whom lists with **You** on the viewer’s rows, and explicit Settle / Re-settle feedback (busy, success, error). Re-settle only when **out of date**, with confirmation that lists **live** obligations. No Prisma migration and no change to settlement math or posting. Compose existing `who-owes-whom` + `settlements` APIs.

## Technical Context

**Language/Version**: TypeScript 5.x / Node.js 22 LTS (existing app)

**Primary Dependencies**: Next.js 15 App Router, React 19, Tailwind, existing Auth.js session, Zod, Vitest; no new packages

**Storage**: PostgreSQL via Prisma — **no new models**; read existing `Settlement`, `SettlementTransfer`, and who-owes-whom derivation

**Testing**: Vitest unit for status/action mapping, “You” copy, in-flight ignore, and sanitized errors; source-layout tests for month control and no Load; integration that live amounts match `getWhoOwesWhom`, Re-settle confirmation uses live (not recorded) amounts, cancel leaves settlement unchanged, authz unchanged, errors stay generic; existing settlement math tests must still pass. The 1-second busy bound is manual (SC-002), not a unit timer.

**Target Platform**: Web application (browser); same deployment as Tracker

**Project Type**: Web application (Next.js full-stack at repo root)

**Performance Goals**: In-progress Settle/Re-settle UI within 1 second of click; month change loads who-owes + optional settlement in parallel (same two calls the dashboard and today’s panel already make)

**Constraints**: Integer minor units as decimal strings; no float money; OIDC session; household member gate; UTC `YYYY-MM` via `?month=`; do not alter `settleHouseholdMonth` / `computeSettlementObligations`

**Scale/Scope**: Settle page + `SettlementPanel` rewrite, dashboard “Settle month” query string, small display helpers, tests. Household dashboard who-owes-whom layout unchanged except the link. No new HTTP routes.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — Settle page requires signed-in household membership (same as household dashboard). GET/POST settlements and who-owes-whom already use `getHouseholdForMember`. Non-members denied. Errors stay generic (no other-household data).
- **II. Mathematical Correctness**: PASS — Display uses existing who-owes-whom and settlement transfer amounts (`bigint` / decimal strings). No new totals. “You” is a label substitution, not a filter. Re-settle still calls existing `POST` (live formula).
- **III. Expense Data Integrity**: PASS — First-time Settle and confirmed Re-settle are the only mutations; they reuse `settleHouseholdMonth`. Cancelled confirmation does not POST. Active (up-to-date) months do not offer a destructive action.
- **IV. Verified Behavior**: PASS — Unit tests for UI status/action, You-copy, in-flight ignore (SC-005), and sanitized errors (SR-003); integration asserts live list equals `getWhoOwesWhom`; after settle, recorded amounts equal POST result; Re-settle cancel leaves GET settlement unchanged; non-member denied; existing `tests/integration/settlement.test.ts` remains green.
- **V. Simplicity**: PASS — No combined settle-view API; client composes two existing endpoints. Reuse `MonthSwitcher` and who-owes-whom visual language. No new notification system (`window.alert` rejected in spec).

Post-design re-check: still PASS — see [research.md](./research.md), [data-model.md](./data-model.md), [contracts/settle-view-ui.md](./contracts/settle-view-ui.md), [quickstart.md](./quickstart.md).

## Project Structure

### Documentation (this feature)

```text
specs/011-settle-view-ux/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── settle-view-ui.md
└── tasks.md             # /speckit-tasks — not created here
```

### Source Code (repository root)

```text
src/lib/
└── settle-view.ts                 # NEW: status/action map, You-copy, canStartSettleAttempt, sanitizeSettleError

src/components/
├── SettlementPanel.tsx            # Rewrite: lists + Settle/Re-settle feedback; props yearMonth, householdId, viewerUserId
├── MonthSwitcher.tsx              # Unchanged; **settle page** owns it (basePath), panel does not render it
└── WhoOwesWhomPanel.tsx           # Unchanged dashboard widget (optional shared row markup only if it stays tiny)

app/(app)/households/[householdId]/
├── settle/page.tsx                # ?month=, membership gate, MonthSwitcher; pass yearMonth, householdId, viewerUserId to panel
└── dashboard/page.tsx             # Settle month link includes ?month={yearMonth}

app/api/v1/households/[householdId]/
├── settlements/route.ts           # Unchanged POST
├── settlements/[yearMonth]/route.ts  # Unchanged GET
└── dashboard/who-owes-whom/route.ts  # Unchanged GET

tests/unit/
└── settle-view.test.ts            # status/action map, You copy, distinguishable fallback

tests/unit/  (or tests/unit/settle-layout.test.ts)
└── settle-layout.test.ts          # settle page uses MonthSwitcher + ?month=; no Load; dashboard link has month=

tests/integration/
└── settle-view.test.ts            # live list matches getWhoOwesWhom; after POST recorded matches; stale confirm uses live; cancel; generic errors
```

**Structure Decision**: Single Next.js app at repo root. The **page** owns `MonthSwitcher` and `?month=`. `SettlementPanel` receives `yearMonth`, `householdId`, and `viewerUserId` (from `requireUser()` in the RSC) and does not render a second month control. Keep math in `src/server/domain/settlement.ts`; keep copy/status/error mapping in a pure `src/lib/settle-view.ts` so the client does not import server services.

## Complexity Tracking

> No constitution violations requiring justification.
