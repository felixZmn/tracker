---
description: "Task list for Category Expense Trends"
---

# Tasks: Category Expense Trends

**Input**: Design documents from `/specs/010-category-expense-trends/`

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

**Purpose**: Wire 010 contract into existing OpenAPI smoke (no schema migration)

- [ ] T001 [P] Extend contract smoke in `tests/contract/openapi-smoke.test.ts` with `CRITICAL_010` against `specs/010-category-expense-trends/contracts/openapi.yaml` (`/dashboard/category-trends`, `/households/{householdId}/dashboard/category-trends`, `defaultCategoryLabel`, `Uncategorized`)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Pure category aggregation, default pick, and display height ratio used by all stories

**⚠️ CRITICAL**: No user story work begins until this phase is complete

- [ ] T002 [P] Add failing unit tests in `tests/unit/category-trends.test.ts` for `aggregateCategoryExpenseTrends`: group by `category.name ?? "Uncategorized"`; zero-fill every window month; omit labels whose window sum is 0; empty rows → empty `categories` and `defaultCategoryLabel` null; default = largest total in `endMonth`, else largest window total, ties `localeCompare`; two Groceries rows in one month sum exactly; 80 then 40 in selected series → height ratios 1 and 0.5 via `categoryBarHeightRatio` even when other months’ income would be larger (CR-006); exact `bigint` only (CR-004)
- [ ] T003 Implement `aggregateCategoryExpenseTrends`, `pickDefaultCategoryLabel`, `categoryBarMaxMinor`, and `categoryBarHeightRatio` in `src/server/domain/category-trends.ts` per `specs/010-category-expense-trends/data-model.md` (Uncategorized label must match cashflow Sankey)
- [ ] T004 Make T002 pass against `src/server/domain/category-trends.ts` in `tests/unit/category-trends.test.ts`
- [ ] T005 Export `buildMonthWindow` from `src/server/services/trend-service.ts` (same helper `getPersonalTrends` already uses) so personal and household category-trend services share the income vs expenses window (CR-002)

**Checkpoint**: Aggregator, default label, height ratio, and month window ready; user stories can proceed

---

## Phase 3: User Story 1 - Expenses by Category Over Recent Months (Priority: P1) 🎯 MVP

**Goal**: Personal dashboard shows a selectable expenses-by-category chart for the same UTC window as income vs expenses; amounts match ordinary expense sums; other users denied

**Independent Test**: Seed two expense categories across several months; open personal dashboard; select each category; monthly bars match independent sums; another user cannot read this user’s series; this user’s series omit the other user’s personal expenses. **Do not ship after this story** — diagram order (FR-007) is complete only after US3.

### Tests for User Story 1 (MANDATORY — authz + money) ⚠️

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation.**
> Money assertions MUST be exact. Authz tests MUST prove denied cross-user access.

- [ ] T006 [P] [US1] Integration tests in `tests/integration/category-trends.test.ts`: `getPersonalCategoryTrends` Groceries 80 then 40 exact strings; August Groceries equals `getCashflowOverview` expenses node labeled Groceries (CR-003); Uncategorized row uses label `Uncategorized`; 100 household grocery the user paid stays 100 (FR-012); settlement received/paid in the same month do **not** appear as a category or change Groceries (FR-011); own-account transfer does not change series (FR-010); expense in July does not appear in a window ending June; `getPersonalCategoryTrends(otherUser)` does not include this user’s amounts (SR-001); user A with Groceries 50 and user B with Groceries 90 → A’s series Groceries total is 50 and does **not** include 90 (SR-003)

### Implementation for User Story 1

- [ ] T007 [US1] Add `getPersonalCategoryTrends` and `serializeCategoryTrendOverview` in `src/server/services/trend-service.ts`: query owner’s non-voided `type=expense` in `buildMonthWindow(endMonth, months)`; include `category.name`; map rows into `aggregateCategoryExpenseTrends`; currency from user; exclude transfer and settlement
- [ ] T008 [US1] Add `GET` in `app/api/v1/dashboard/category-trends/route.ts` (`requireUser`, `endMonth` required, `months` default 6 range 1–24, serialize DTO) mirroring `app/api/v1/dashboard/trends/route.ts`
- [ ] T009 [US1] Make T006 pass against `getPersonalCategoryTrends` in `src/server/services/trend-service.ts`
- [ ] T010 [P] [US1] Build `src/components/CategoryExpenseBars.tsx`: category `<select>` from series labels; one bar per window month; scale with `categoryBarMaxMinor` / `categoryBarHeightRatio` on the **selected** series only; empty `categories` → empty state (FR-013); visual pattern aligned with `src/components/IncomeExpenseBars.tsx` but a single series. MUST NOT render `MonthSwitcher` or write `month` / `endMonth` search params (SC-004)
- [ ] T011 [US1] Add `src/components/DashboardTrendCharts.tsx` that fetches `/api/v1/dashboard/category-trends?endMonth={yearMonth}&months=6` and renders `CategoryExpenseBars`. Category `<select>` MUST NOT call `router.push` / `router.replace` or change `?month=` (FR-003, SC-004)
- [ ] T012 [US1] Render `DashboardTrendCharts` after `CashflowSankey` in `app/(app)/dashboard/page.tsx`. Income vs expenses may still sit in `DashboardExtras` above the Sankey until T021–T028 — **FR-007 / SC-003 are not satisfied until US3**; do not treat this checkpoint as a shippable dashboard layout

**Checkpoint**: US1 demoable for **math and selector only** — personal category totals and local select. Layout order is US3.

---

## Phase 4: User Story 2 - Page Month Still Drives Every Cashflow Chart (Priority: P1)

**Goal**: Page `?month=` is the only period control; both bar windows end at that month; selected category survives month changes when still in the new list

**Independent Test**: Pick a non-current month; category-trend window end and `getPersonalTrends` window end match; change category without resetting month; after a month change, keep Groceries if it still has spend

### Tests for User Story 2 (MANDATORY — money window) ⚠️

- [ ] T013 [US2] Integration assertions in `tests/integration/category-trends.test.ts`: `getPersonalCategoryTrends(user, endMonth, 6)` `endMonth` and `months[]` last element equal that `endMonth`; `months.length === 6` and matches `getPersonalTrends` yearMonths (CR-002); empty expense window → `categories: []` and `defaultCategoryLabel` null (do not mark [P] — same file as T006)
- [ ] T014 [P] [US2] Unit tests in `tests/unit/category-trends.test.ts` for `resolveSelectedCategory(previousLabel, categories, defaultCategoryLabel)`: keep previous if still present; else use default; both missing → null

### Implementation for User Story 2

- [ ] T015 [US2] Add `resolveSelectedCategory` in `src/server/domain/category-trends.ts`; use it in `src/components/CategoryExpenseBars.tsx` when `categories` change (month navigation). `DashboardTrendCharts` in `src/components/DashboardTrendCharts.tsx` MUST pass the page `yearMonth` as `endMonth` only (no second month control; select still MUST NOT mutate `?month=`)
- [ ] T016 [US2] Make T013 pass in `tests/integration/category-trends.test.ts` and T014 pass in `tests/unit/category-trends.test.ts`

**Checkpoint**: US2 demoable — one page month drives Sankey and both bar windows; category select is local

---

## Phase 5: User Story 3 - Shared Diagram Order on Personal and Household Dashboards (Priority: P1)

**Goal**: Both dashboards show Sankey → income vs expenses → expenses by category as a contiguous block. Personal balances stay above; household who-owes-whom stays below. Household series use household-scoped expenses (name merge); non-members denied

**Independent Test**: Personal page order month → balances → three diagrams → transactions; household page Sankey → bars → category → who-owes-whom; two members’ “Rent” merge; stranger denied

### Tests for User Story 3 (MANDATORY — authz + money + layout) ⚠️

- [ ] T017 [P] [US3] Integration tests in `tests/integration/household-category-trends.test.ts`: `getHouseholdCategoryTrends` sums household expenses by category name; two members both booking Rent merge into one series with exact sum (CR-005); selected-month Rent equals household Sankey expenses node Rent (CR-003); a member’s personal-only expense (no `householdId`) is omitted; settlement rows omitted; non-member `getHouseholdForMember` / `getHouseholdCategoryTrends` denied (SR-002)
- [ ] T023 [P] [US3] Failing composition tests in `tests/unit/dashboard-layout.test.ts` (read source files; FR-007, FR-008, SC-003, SC-004): `app/(app)/dashboard/page.tsx` contains `MonthSwitcher`, `DashboardExtras`, `CashflowSankey`, `DashboardTrendCharts` in that order and a transactions section after the charts; `src/components/DashboardExtras.tsx` does **not** import `IncomeExpenseBars`; `src/components/DashboardTrendCharts.tsx` renders `IncomeExpenseBars` before `CategoryExpenseBars`; `src/components/HouseholdDashboardView.tsx` renders `CashflowSankey`, `IncomeExpenseBars`, `CategoryExpenseBars`, `WhoOwesWhomPanel` in that order and does not import `AccountBalanceList` or `TransactionList`; `src/components/CategoryExpenseBars.tsx` does not import `MonthSwitcher` and does not contain `month=` or `endMonth` navigation

### Implementation for User Story 3

- [ ] T018 [US3] Add `getHouseholdCategoryTrends` in `src/server/services/household-cashflow-service.ts`: `getHouseholdForMember` then query `householdId` + `type=expense` + `voidedAt: null` in `buildMonthWindow` from `src/server/services/trend-service.ts`; reuse `aggregateCategoryExpenseTrends` and `serializeCategoryTrendOverview`
- [ ] T019 [US3] Add `GET` in `app/api/v1/households/[householdId]/dashboard/category-trends/route.ts` (`requireHouseholdMember`, same `endMonth`/`months` validation as household trends)
- [ ] T020 [US3] Make T017 pass against `getHouseholdCategoryTrends` in `src/server/services/household-cashflow-service.ts`
- [ ] T021 [US3] Remove the income vs expenses section from `src/components/DashboardExtras.tsx` (keep account balances, transfer button, and `/api/v1/dashboard/balances` fetch)
- [ ] T022 [US3] Extend `src/components/DashboardTrendCharts.tsx` to also fetch `/api/v1/dashboard/trends?endMonth={yearMonth}&months=6` and render `IncomeExpenseBars` **then** `CategoryExpenseBars`
- [ ] T024 [US3] Update `src/components/HouseholdDashboardView.tsx`: fetch household `category-trends` with the same `endMonth`; render `CashflowSankey`, `IncomeExpenseBars`, `CategoryExpenseBars`, then `WhoOwesWhomPanel` (no personal balances/transactions)
- [ ] T028 [US3] Make T023 pass in `tests/unit/dashboard-layout.test.ts`. Ensure `app/(app)/dashboard/page.tsx` body order is `MonthSwitcher`, `DashboardExtras`, `CashflowSankey`, `DashboardTrendCharts`, transactions (FR-007, FR-008)

**Checkpoint**: US3 demoable — dashboards share the three-diagram stack; household math and authz hold; layout tests green

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Contract smoke, query guard, quickstart

- [ ] T025 [P] Make T001 pass (`tests/contract/openapi-smoke.test.ts` vs `specs/010-category-expense-trends/contracts/openapi.yaml`)
- [ ] T026 [P] Confirm category-trend queries in `src/server/services/trend-service.ts` and `src/server/services/household-cashflow-service.ts` use `type=expense` only (no accidental settlement/transfer include); income vs expenses services unchanged
- [ ] T027 Run `specs/010-category-expense-trends/quickstart.md` automated checks: `tests/unit/category-trends.test.ts`, `tests/unit/dashboard-layout.test.ts`, `tests/integration/category-trends.test.ts`, `tests/integration/household-category-trends.test.ts`, `tests/contract/openapi-smoke.test.ts`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS all user stories
- **User Stories (Phase 3–5)**: All depend on Foundational; sequential P1 order recommended because US3 reuses `CategoryExpenseBars` / `DashboardTrendCharts` from US1
- **Polish (Phase 6)**: Depends on desired stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: After Foundational — personal API + chart on the personal dashboard
- **User Story 2 (P1)**: After US1 — same personal endpoint and `CategoryExpenseBars` selection persistence (T013 same file as T006)
- **User Story 3 (P1)**: After US1 UI (`CategoryExpenseBars`, `DashboardTrendCharts`); household API (T017–T020) can start after Foundational in parallel with US1 service work (different files). Layout tests T023 can be written in parallel with T017; they pass only after T021–T024 + T028.

### Within Each User Story

- Tests MUST be written and FAIL before implementation
- Domain helpers before services
- Services before routes
- Chart component before dashboard wiring
- Story complete before moving to next

### Parallel Opportunities

- T001 // T002 (smoke vs unit file)
- T006 // T010 (integration tests vs `CategoryExpenseBars.tsx`)
- T014 // T013 (unit vs integration files)
- T017 // T023 // US1 T007–T009 after T004 (household tests, layout tests, personal services)
- T025 // T026 in polish

---

## Parallel Example: User Story 1

```bash
# After T005:
Task: "Integration tests in tests/integration/category-trends.test.ts"
Task: "Build CategoryExpenseBars in src/components/CategoryExpenseBars.tsx"
# Then sequential:
Task: "Add getPersonalCategoryTrends in src/server/services/trend-service.ts"
Task: "Add GET app/api/v1/dashboard/category-trends/route.ts"
Task: "Make T006 pass"
Task: "DashboardTrendCharts + dashboard page.tsx"
```

---

## Implementation Strategy

### MVP First (through User Story 3)

1. Complete Phase 1–2
2. Complete Phase 3 (personal category math + selector) — **not** a shippable dashboard
3. Complete Phase 4 (page month + persist selection)
4. Complete Phase 5 (diagram order + household) — **this is the shippable increment for the spec**
5. Polish → contract smoke + quickstart

### Incremental Delivery

1. Setup + Foundational → aggregator and window helper
2. US1 → personal category-trends API and chart (math/selector only; layout still wrong)
3. US2 → page month is the only period control
4. US3 → matching household dashboard, FR-007 order, layout tests green
5. Polish → contract smoke + quickstart

### Parallel Team Strategy

Prefer one implementer sequential US1 → US2 → US3 on `DashboardTrendCharts.tsx` / `page.tsx`. Household service tests (T017) can be written in parallel with personal integration tests (T006).

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story
- No Prisma migration; no new packages
- Verify tests fail before implementing
- Suggested shippable increment: US1 + US2 + US3 (personal math, page month, then FR-007 layout + household). Do **not** ship after US1 — income vs expenses may still sit above the Sankey until T021–T028.
