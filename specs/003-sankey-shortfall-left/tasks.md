# Tasks: Sankey Shortfall on the Left

**Input**: Design documents from `/specs/003-sankey-shortfall-left/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Tests**: Per Tracker constitution, tests are **mandatory** for monetary calculation paths. Update/extend `tests/unit/sankey-layout.test.ts` for shortfall-left conservation (exact minor units).

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2)
- Include exact file paths in descriptions

## Path Conventions

- Single project at repository root: `src/`, `tests/`, `app/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm feature branch and design artifacts before code changes

- [x] T001 Confirm git branch is `003-sankey-shortfall-left` and review [contracts/sankey-layout.md](./contracts/sankey-layout.md) invariants before editing layout code

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: No new infra — establish the shared layout entry points both stories rely on

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T002 Locate shared consumers of `buildSankeyModel` in `src/lib/sankey-layout.ts` and `src/components/CashflowSankey.tsx` (personal `app/(app)/dashboard/` and household `app/(app)/households/[id]/`) so both stories share one layout path

**Checkpoint**: Foundation ready — user story implementation can begin

---

## Phase 3: User Story 1 - Shortfall Appears as a Left-Side Source (Priority: P1) 🎯 MVP

**Goal**: When expenses exceed incomes, shortfall is a left-side source into Cashflow; leftover stays on the right; labels and empty state remain correct.

**Independent Test**: Run `pnpm exec vitest run tests/unit/sankey-layout.test.ts` — shortfall fixtures assert `side: "left"` and `shortfall → hub`; leftover fixtures assert right leftover; break-even/empty unchanged.

### Tests for User Story 1 (MANDATORY — money math) ⚠️

> **NOTE: Write/update these tests FIRST, ensure they FAIL before implementation.**

- [x] T003 [P] [US1] Update shortfall unit test in `tests/unit/sankey-layout.test.ts` to expect `side: "left"`, link `shortfall → hub`, and no right-side shortfall (must fail against current right-side layout)
- [x] T004 [P] [US1] Add exact conservation cases in `tests/unit/sankey-layout.test.ts` for shortfall month (inbound hub = income + shortfall = expense total), leftover month (outbound = expense + leftover), break-even (neither node), and expenses-only shortfall

### Implementation for User Story 1

- [x] T005 [US1] Change shortfall branch in `src/lib/sankey-layout.ts` to emit `side: "left"`, id `left:shortfall`, left label position, and link `shortfall → hub` (after income nodes); keep leftover on the right
- [x] T006 [US1] Update label placement in `src/components/CashflowSankey.tsx` so left-side nodes (including `kind: "shortfall"`) use end-anchored labels to the left of the node rect
- [x] T007 [US1] Run `pnpm exec vitest run tests/unit/sankey-layout.test.ts` and fix until T003–T004 pass

**Checkpoint**: User Story 1 fully functional and testable independently (MVP)

---

## Phase 4: User Story 2 - Same Layout on Personal and Household Overviews (Priority: P2)

**Goal**: Personal and household dashboards both show shortfall-left / leftover-right via the shared component.

**Independent Test**: Confirm both dashboard routes render `CashflowSankey` (no household-specific shortfall-right path); optional UI smoke per [quickstart.md](./quickstart.md).

### Tests for User Story 2

- [x] T008 [P] [US2] Add a focused assertion or comment-backed check in `tests/unit/sankey-layout.test.ts` (or a small colocated note in the test file) that personal and household UIs share `buildSankeyModel` / `CashflowSankey` so layout rules apply once

### Implementation for User Story 2

- [x] T009 [US2] Verify `app/(app)/dashboard/` and `app/(app)/households/[id]/` both use `CashflowSankey` with no duplicate/local Sankey layout that still places shortfall on the right; remove or fix any divergent path if found

**Checkpoint**: User Stories 1 and 2 both work; household matches personal layout rules

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Validation and doc touch-ups

- [x] T010 [P] Run quickstart validation from `specs/003-sankey-shortfall-left/quickstart.md` (`pnpm exec vitest run tests/unit/sankey-layout.test.ts`)
- [x] T011 [P] Spot-check leftover and shortfall summary line below the chart in `src/components/CashflowSankey.tsx` still matches signed `leftoverMinor` display (no regression)
- [x] T012 Update feature status in `specs/003-sankey-shortfall-left/spec.md` from Draft to Implemented when done (optional commit hygiene)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS user stories
- **User Story 1 (Phase 3)**: Depends on Foundational — MVP
- **User Story 2 (Phase 4)**: Depends on US1 layout change (shared component); independently verifiable via shared usage
- **Polish (Phase 5)**: Depends on US1 (and US2 if verifying household)

### User Story Dependencies

- **User Story 1 (P1)**: After Foundational — no dependency on US2
- **User Story 2 (P2)**: After US1 implementation (same `CashflowSankey` / layout helper); no separate layout algorithm

### Within Each User Story

- Tests MUST be written/updated and FAIL before layout implementation
- Layout model before UI label fix
- Story complete before polish

### Parallel Opportunities

- T003 and T004 can run in parallel (same file — prefer sequential if single editor)
- T010 and T011 can run in parallel after implementation
- US2 is thin verification once US1 lands; little parallelism across stories

---

## Parallel Example: User Story 1

```bash
# Prefer sequential in one file, but logically:
Task: "Update shortfall unit test in tests/unit/sankey-layout.test.ts"
Task: "Add exact conservation cases in tests/unit/sankey-layout.test.ts"

# Then implement:
Task: "Change shortfall branch in src/lib/sankey-layout.ts"
Task: "Update label placement in src/components/CashflowSankey.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1–2
2. Complete Phase 3 (tests → layout → UI → vitest)
3. **STOP and VALIDATE** via unit tests
4. Optionally demo personal dashboard shortfall month

### Incremental Delivery

1. Setup + Foundational
2. US1 → MVP (shortfall left)
3. US2 → confirm household shares path
4. Polish / quickstart

### Parallel Team Strategy

Single-developer feature; one person owns US1 then US2 verification.

---

## Notes

- No Prisma, OpenAPI, or cashflow service changes
- Do not reintroduce right-side shortfall destination links
- Money amounts remain integer minor units; d3 link `value` is display-only magnitude
- Commit after US1 MVP if desired via `/speckit-git-commit`
