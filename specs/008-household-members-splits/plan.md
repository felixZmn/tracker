# Implementation Plan: Household Members & Configurable Splits

**Branch**: `008-household-members-splits` | **Date**: 2026-08-13 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/008-household-members-splits/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Give active household members a **roster** (who is in the household, pending invites, current default shares), a **free default split** editor (any integer bps totaling 10000, historized), and **leave/remove** with confirmation. Leave/remove stays atomic with a new split version (optional explicit remaining shares, else proportional integer scale). Tighten the exit gate so unsettled months block when the person **paid** a household expense **or** appears in that month’s effective split. Reuse existing Next.js + Prisma models (`HouseholdMembership`, `SplitRatioVersion`); no new tables. Primary gaps today are UI + GET roster + FR-010 predicate + optional DELETE body — `POST /split-ratios` and invitee `shares` on accept already exist.

## Technical Context

**Language/Version**: TypeScript 5.x / Node.js 22 LTS (engines in package.json may be higher; match existing app)

**Primary Dependencies**: Next.js 15 (App Router), Prisma, Auth.js (OIDC), Zod, Vitest, Playwright (existing)

**Storage**: PostgreSQL via Prisma — **no new models**; extend queries/behavior on `HouseholdMembership`, `SplitRatioVersion`/`SplitRatioShare`, `HouseholdInvite`, `Transaction`, `Settlement`

**Testing**: Vitest unit (`scaleRemainingShares`) + integration split by story (`household-members-roster.test.ts`, `household-members-splits.test.ts`, `household-members-leave.test.ts`, `household-members-remove.test.ts`) for roster authz, 70/30 historize + override-after-default, FR-010 UTC gate, leave scale/explicit, last member, invitee custom accept; contract smoke for 008 OpenAPI paths

**Target Platform**: Web application (browser); same deployment as current Tracker

**Project Type**: Web application (Next.js full-stack at repo root)

**Performance Goals**: Roster + split save + leave within normal interactive latency of existing household APIs; FR-010 scan limited to the household’s expense months (small flats)

**Constraints**: Integer `shareBps` totaling 10000; integer minor-unit money unchanged; OIDC session required; deny-closed for non-members; last member cannot exit; dissolve out of scope; FR-010 months are UTC `YYYY-MM`; concurrent split POSTs last-write-wins

**Scale/Scope**: Small households (shared flats); deltas to membership/household services, one new GET route, Households UI, PendingInvites editor, tests

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — Roster, split mutate, leave, and remove require authenticated **active** membership; pending invitees and former members denied; identities limited to name/email; invite tokens not on roster; any-member remove matches clarified trust model (no admin role).
- **II. Mathematical Correctness**: PASS — Shares stay integer basis points totaling 10000; scale uses truncating integer division + leftover by ascending userId (same family as `allocateByShareBps`); `R=0` uses existing `equalShares`; expense owed amounts unchanged (existing remainder rule); UI does not own split math.
- **III. Expense Data Integrity**: PASS — Leave/remove + new split version + recurring auto-disable in one transaction; rejected invalid shares write nothing; historized versions keep past expense effective splits; personal ledger retained after leave.
- **IV. Verified Behavior**: PASS — Plan requires unit tests for scale exact bps and integration tests for FR-010, 70/30 vs prior default, per-expense override after default change, labeled split history, 0% still on roster, deny-closed roster, last-member 409, invitee accept shares.
- **V. Simplicity**: PASS — No new tables or split stores; reuse `SplitOverrideEditor` and existing POST split-ratios / DELETE member; one roster GET.

Post-design re-check: still PASS — see [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md).

## Project Structure

### Documentation (this feature)

```text
specs/008-household-members-splits/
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
└── split.ts                          # add scaleRemainingShares

src/server/services/
├── membership-service.ts             # FR-010 gate; optional shares; scale in same TX
├── household-service.ts              # listHouseholdRoster; labeled split history
└── invite-service.ts                 # already validates invitee shares (keep)

app/api/v1/households/[householdId]/
├── members/route.ts                  # NEW GET roster
├── members/[userId]/route.ts         # DELETE + optional JSON body
└── split-ratios/route.ts             # GET add labels on shares

src/components/
├── HouseholdPanel.tsx                # roster, split editor, leave/remove + confirm
├── PendingInvites.tsx                # SplitOverrideEditor before accept
└── SplitOverrideEditor.tsx           # reuse
app/(app)/households/page.tsx         # existing host of HouseholdPanel
app/(app)/invites/[token]/page.tsx    # already has editor — keep

tests/unit/
└── split.test.ts                     # scaleRemainingShares cases

tests/integration/
├── household-members-roster.test.ts   # US1 roster authz + 0% still listed
├── household-members-splits.test.ts   # US2 70/30, override, labels, accept
├── household-members-leave.test.ts    # US3 FR-010 + scale/explicit
└── household-members-remove.test.ts   # US4 remove other member

tests/contract/
└── openapi-smoke.test.ts             # CRITICAL_008 paths
```

**Structure Decision**: Single Next.js app at repo root (existing layout). Feature is service + route + UI deltas; new math lives next to `allocateByShareBps`.

## Complexity Tracking

> No constitution violations requiring justification.
