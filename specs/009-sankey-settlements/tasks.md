---
description: "Task list for Personal Sankey Settlements"
---

# Tasks: Personal Sankey Settlements

**Input**: Design documents from `/specs/009-sankey-settlements/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Mandatory for authz and monetary calculation (Tracker constitution). Included in all three stories.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Fullstack Next.js at repo root per plan.md: `app/`, `src/`, `tests/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Wire 009 contract into existing OpenAPI smoke (no schema migration)

- [X] T001 [P] Extend contract smoke in `tests/contract/openapi-smoke.test.ts` with `CRITICAL_009` against `specs/009-sankey-settlements/contracts/openapi.yaml` (personal `/dashboard/cashflow` and `/dashboard/trends` settlement semantics; household cashflow “income/expense only”)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Pure settlement direction, labels, and leftover identity used by all stories

**⚠️ CRITICAL**: No user story work begins until this phase is complete

- [X] T002 [P] Add failing unit tests in `tests/unit/cashflow.test.ts` for `classifySettlementDirection` and `settlementCashflowLabel`: `toUserId === userId` → received; `fromUserId === userId` → paid; missing transfer → null; labels `Settlements received — Flat` / `Settlements paid — Flat` and unlabeled fallbacks; 1 minor-unit received still classified (no silent drop)
- [X] T003 [P] Add failing unit tests in `tests/unit/cashflow-totals.test.ts` for `computePersonalCashflowTotals`: 100 ordinary expense + 50 received → leftover `-50`; leftover month (income+received > expense+paid); shortfall month; break-even zero; exact `bigint` only (CR-005)
- [X] T004 Implement `classifySettlementDirection`, `settlementCashflowLabel`, and `computePersonalCashflowTotals` in `src/server/domain/cashflow.ts` per `specs/009-sankey-settlements/data-model.md` (same direction rule as `src/server/domain/balance.ts` FR-021)
- [X] T005 Make T002 pass against `src/server/domain/cashflow.ts` in `tests/unit/cashflow.test.ts` and T003 pass in `tests/unit/cashflow-totals.test.ts`

**Checkpoint**: Direction, labels, and leftover formula ready; user stories can proceed

---

## Phase 3: User Story 1 - See Household Settlements on the Personal Overview (Priority: P1) 🎯 MVP

**Goal**: Personal monthly cashflow includes non-voided settlement legs as per-household income (received) and expense (paid) nodes; ordinary household payments stay at full amount; other users denied

**Independent Test**: Household A received + household B paid of known amounts appear as distinct labeled nodes; month with no settlements looks as today; user B cannot read user A’s overview

### Tests for User Story 1 (MANDATORY — authz + money) ⚠️

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation.**
> Money assertions MUST be exact. Authz tests MUST prove denied cross-user access.

- [X] T006 [P] [US1] Integration tests in `tests/integration/cashflow-settlements.test.ts`: received node `Settlements received — {name}` exact amount; paid node `Settlements paid — {name}`; two households → two nodes not netted; same-household received+paid → two nodes; 100 grocery + 50 received keeps grocery 100 and adds 50 income; voided settlement omitted; stale non-voided included; settlement-only month non-empty; no-settlement month has no settlement labels; 1 minor-unit settlement still appears; own-account transfer in the same month does not change income/expense/leftover (FR-008); settlement effective in July does not appear in August overview; `getCashflowOverview(otherUser)` does not include this user’s amounts (SR-001)

### Implementation for User Story 1

- [X] T007 [US1] Extend `getCashflowOverview` in `src/server/services/cashflow-service.ts`: query `type ∈ {income, expense, settlement}` for the owner and UTC month; include `settlementTransfer` and `household`; ordinary rows still group by category; settlement rows group by household + direction via `src/server/domain/cashflow.ts`; skip voided and skip settlement rows without transfer; **do not** filter on `Settlement.status`; leftover via `computePersonalCashflowTotals`; exclude `type=transfer`; remove the “settlement txs are excluded” comment
- [X] T008 [US1] Make T006 pass against `getCashflowOverview` in `src/server/services/cashflow-service.ts` (existing `app/api/v1/dashboard/cashflow/route.ts` already passes the DTO through)

**Checkpoint**: US1 demoable — personal Sankey DTO shows per-household settlement nodes

---

## Phase 4: User Story 2 - Overview Totals Still Add Up After Settlements (Priority: P1)

**Goal**: leftover/shortfall and Sankey conservation use personal income total (ordinary + received) vs expense total (ordinary + paid); leftover figure matches the diagram (SC-007)

**Independent Test**: Known four totals → leftover/shortfall exact; `buildSankeyModel` left/right identity; leftover figure uses same `leftoverMinor`

### Tests for User Story 2 (MANDATORY — money) ⚠️

- [X] T009 [P] [US2] Unit tests in `tests/unit/sankey-layout.test.ts`: incomes include a settlement-received label and expenses a settlement-paid label; leftoverMinor > 0 leftover is right; leftoverMinor < 0 shortfall is left; inbound link values equal outbound; 1 minor-unit settlement node is present (not dropped)
- [X] T010 [US2] Integration assertions in `tests/integration/cashflow-settlements.test.ts`: `leftoverMinor` equals `incomeTotalMinor − expenseTotalMinor` with settlements included; leftover month / shortfall month / break-even match CR-004 (do not mark [P] — same file as T006)

### Implementation for User Story 2

- [X] T011 [US2] If `src/components/CashflowSankey.tsx` treats a month as empty when only settlement nodes exist (despite non-zero `incomes`/`expenses`/totals), fix that empty-state condition only. Do not change leftover display: it already uses `data.leftoverMinor` from T007
- [X] T012 [US2] Make T009 pass in `tests/unit/sankey-layout.test.ts` and T010 pass in `tests/integration/cashflow-settlements.test.ts`

**Checkpoint**: US2 demoable — leftover/shortfall matches combined totals

---

## Phase 5: User Story 3 - Settlements Count in Every Personal Money View (Priority: P1)

**Goal**: Personal multi-month bars use the same income/expense totals as personal cashflow (two bars, no extra household series). Household cashflow and household trends stay income/expense only

**Independent Test**: Personal trends month totals equal cashflow income/expense for that month; household overview for the same month has no settlement labels and unchanged ordinary household totals

### Tests for User Story 3 (MANDATORY — money + household isolation) ⚠️

- [X] T013 [P] [US3] Integration tests in `tests/integration/trends.test.ts`: `getPersonalTrends` for a window including the 100 grocery + 50 received month has `incomeTotalMinor`/`expenseTotalMinor` equal to that month’s personal cashflow; a month with no settlements matches ordinary-only totals; still exactly two series (no per-household fields); own-account transfer does not change that month’s trend totals (FR-008); `getPersonalTrends(otherUser)` does not include this user’s settlement amounts (SR-001 / SC-005)
- [X] T014 [P] [US3] Integration tests in `tests/integration/household-cashflow.test.ts`: `getHouseholdCashflowOverview` and `getHouseholdTrends` for the settled household month do **not** include settlement labels or settlement amounts; household expense total remains the household grocery, not personal settlement legs. Non-member still denied (`getHouseholdForMember`)

### Implementation for User Story 3

- [X] T015 [US3] Extend `getPersonalTrends` in `src/server/services/trend-service.ts`: include non-voided `type=settlement` in the window; classify via `classifySettlementDirection`; add received to income and paid to expense; keep `type=transfer` out; do not change `getHouseholdTrends` in `src/server/services/household-cashflow-service.ts`
- [X] T016 [US3] Make T013 pass in `tests/integration/trends.test.ts` and T014 pass in `tests/integration/household-cashflow.test.ts`; `src/components/IncomeExpenseBars.tsx` stays two bars (no UI series change)

**Checkpoint**: US3 demoable — personal bars match cashflow; household charts unchanged

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Contract smoke, household query guard, quickstart

- [X] T017 [P] Make T001 pass (`tests/contract/openapi-smoke.test.ts` vs `specs/009-sankey-settlements/contracts/openapi.yaml`)
- [X] T018 [P] Confirm `src/server/services/household-cashflow-service.ts` still queries `type ∈ {income, expense}` only (no accidental settlement include)
- [X] T019 Run `specs/009-sankey-settlements/quickstart.md` automated checks: `tests/unit/cashflow.test.ts`, `tests/unit/cashflow-totals.test.ts`, `tests/unit/sankey-layout.test.ts`, `tests/integration/cashflow-settlements.test.ts`, `tests/integration/trends.test.ts`, `tests/integration/household-cashflow.test.ts`, `tests/contract/openapi-smoke.test.ts`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS all user stories
- **User Stories (Phase 3–5)**: All depend on Foundational; sequential P1 order recommended because they share `getCashflowOverview` totals
- **Polish (Phase 6)**: Depends on desired stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: After Foundational — personal cashflow nodes
- **User Story 2 (P1)**: After US1 — leftover/shortfall uses those totals (`CashflowSankey` / `buildSankeyModel`); T010 same file as T006 so after T006
- **User Story 3 (P1)**: After US1 so CR-006 can assert trend totals equal cashflow; T013 and T014 are parallel (different files)

### Within Each User Story

- Tests MUST be written and FAIL before implementation
- Domain helpers before services
- Services before relying on existing routes
- Story complete before moving to next

### Parallel Opportunities

- T001 // T002 // T003 (three different files)
- T009 // T006 (different files); T010 after T006 (same integration file)
- T013 // T014 (trends.test.ts vs household-cashflow.test.ts)
- T017 // T018 in polish

---

## Parallel Example: User Story 1

```bash
# After T005:
Task: "Integration tests in tests/integration/cashflow-settlements.test.ts"
# Then sequential:
Task: "Extend getCashflowOverview in src/server/services/cashflow-service.ts"
Task: "Make T006 pass"
```

---

## Implementation Strategy

### MVP First (User Story 1 + leftover from US2)

1. Complete Phase 1–2
2. Complete Phase 3 (US1 nodes)
3. Complete Phase 4 (US2 leftover identity) — Sankey is wrong without this
4. **STOP and VALIDATE** personal overview
5. Add US3 trends + household isolation

### Incremental Delivery

1. Setup + Foundational → classifier and totals helper
2. US1 → personal Sankey DTO with settlement nodes
3. US2 → leftover/shortfall conservation
4. US3 → personal bars + household unchanged
5. Polish → contract smoke + quickstart

### Parallel Team Strategy

Single-file `cashflow-service.ts` / `trend-service.ts` — prefer one implementer sequential US1 → US2 → US3; tests in different files can be written in parallel first.

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story
- No Prisma migration; no new UI components unless empty-state in `CashflowSankey.tsx` treats settlement-only as empty
- Verify tests fail before implementing
- Suggested MVP: US1 + US2 (visible settlements with correct leftover). US3 is the same totals on bars plus household non-regression
