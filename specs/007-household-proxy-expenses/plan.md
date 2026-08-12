# Implementation Plan: Household Proxy Expenses

**Branch**: `007-household-proxy-expenses` | **Date**: 2026-08-12 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/007-household-proxy-expenses/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Enable active household members to create household-tagged expenses **for another active member** (designated owner/payer), and to edit/void shared-list expenses (household-tagged or proxy-created). Extend household-scoped recurring **expense** definitions so the designated owner can be self or another active member; auto-disable those definitions when the designated owner leaves. Persist recorder/last-actor attribution without changing settlement math (payer remains `Transaction.userId`). Reuse existing Next.js + Prisma stack; extend transaction and recurring authz with one shared membership-overlap helper—no new notification system.

## Technical Context

**Language/Version**: TypeScript 5.x / Node.js 22 LTS

**Primary Dependencies**: Next.js 15 (App Router), Prisma, Auth.js (OIDC), Zod, Vitest, Playwright (existing)

**Storage**: PostgreSQL via Prisma — extend `Transaction` and `RecurringDefinition` (attribution + proxy provenance); no new money representation

**Testing**: Vitest integration/contract tests for authz and exact minor-unit balance/settlement; Playwright smoke for Add Transaction “for member” flow (see tasks polish phase)

**Target Platform**: Web application (browser); same deployment as current Tracker

**Project Type**: Web application (Next.js full-stack at repo root)

**Performance Goals**: Proxy create/edit within normal interactive latency of existing transaction APIs; leave-household auto-disable of recurring defs completes in the same request as membership leave

**Constraints**: Integer minor units only; OIDC session required; proxy create requires household tag; shared-list mutate must not open private personal ledgers; no income proxy; no dedicated notifications (FR-015)

**Scale/Scope**: Small households (shared flats); deltas to existing transaction/recurring/membership services and Add Transaction + recurring UI

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — Explicit share model: active co-members may proxy-create household-tagged expenses for each other and mutate household-tagged or proxy-created expenses only; self-entered personal untagged remain owner-only; deny closed for non-members / pending invitees; authz covered by automated tests.
- **II. Mathematical Correctness**: PASS — No new money types; proxy expenses use existing `amountMinor` BIGINT path; settlement payer remains designated owner (`userId`), not recorder.
- **III. Expense Data Integrity**: PASS — Clear owner (`userId`) vs actor (`createdByUserId` / `updatedByUserId`); proxy provenance flag; atomic create/update; leave triggers auto-disable of affected recurring defs.
- **IV. Verified Behavior**: PASS — Plan requires integration tests for proxy create deny/allow, shared-list mutate boundaries, settlement payer attribution, recurring generation for other member, leave auto-disable.
- **V. Simplicity**: PASS — Extend existing transaction/recurring services and OpenAPI; one authz helper for membership overlap + shared-list rules; no notification subsystem.

Post-design re-check: still PASS — see [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md).

## Project Structure

### Documentation (this feature)

```text
specs/007-household-proxy-expenses/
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
prisma/
├── schema.prisma                    # Transaction + RecurringDefinition attribution fields
└── migrations/                      # new migration

src/server/
├── auth/guards.ts                   # optional helpers; prefer service-local checks
└── services/
    ├── transaction-service.ts       # proxy create + shared-list mutate authz
    ├── recurring-service.ts         # designated owner on create/patch; generation
    ├── membership-service.ts        # leave/remove → auto-disable recurring (FR-014)
    └── household-proxy-authz.ts     # NEW: shared membership + shared-list predicates

app/api/v1/
├── transactions/route.ts
├── transactions/[transactionId]/route.ts
├── recurring/route.ts
└── recurring/[definitionId]/route.ts

src/components/
├── AddTransactionDialog.tsx         # owner picker when household selected
├── TransactionList.tsx              # shared-list edit/void + attribution
├── RecurringSettings.tsx            # household + designated owner (or household UI)
└── (transaction edit dialog)        # untag warning FR-016; owner picker on create

tests/integration/
├── household-proxy-expenses.test.ts # NEW primary authz + math fixtures
└── (extend household-former-member / recurring as needed)

tests/contract/
└── (extend openapi-smoke / transaction Zod mirrors)
```

**Structure Decision**: Single Next.js app at repo root (existing layout). Feature is service + schema + UI deltas; new shared authz module under `src/server/services/` to keep one authorization path.

## Complexity Tracking

> No constitution violations requiring justification.
