---
description: "Task list for Household Settle View UX"
---

# Tasks: Household Settle View UX

**Input**: Design documents from `/specs/011-settle-view-ux/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Mandatory for authz and monetary calculation (Tracker constitution). Included in US1 and US2. US3 is copy/layout; still has source tests so jargon does not leak.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Fullstack Next.js at repo root per plan.md: `app/`, `src/`, `tests/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: UI-contract smoke (no schema migration, no new OpenAPI paths)

- [X] T001 [P] Add a source/contract smoke in `tests/unit/settle-layout.test.ts` that `specs/011-settle-view-ux/contracts/settle-view-ui.md` lists existing paths `who-owes-whom`, `settlements`, `?month=`, and the status map `live` → Not settled yet, `active` → Settled, `stale` → Out of date

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Pure UI status/action mapping and obligation copy used by all stories

**⚠️ CRITICAL**: No user story work begins until this phase is complete

- [X] T002 [P] Add failing unit tests in `tests/unit/settle-view.test.ts` for `mapSettleUiStatus`, `settlePrimaryAction`, `obligationLine`, `canStartSettleAttempt`, and `sanitizeSettleError`: `live` → `not_settled` + `settle`; `active` → `settled` + `none`; `stale` → `out_of_date` + `resettle`; viewer as payer → `You owe {name}`; viewer as recipient → `{name} owes you`; other rows `{from} owes {to}`; missing labels must not both render as identical `Member` (distinguishable suffix); amounts are not reformatted here (CR-001); `canStartSettleAttempt(true)` is false (SC-005); `sanitizeSettleError` maps unknown/foreign payloads (emails, other household ids) to `Could not settle this month` and may pass through the existing generic “Nothing to settle for this month” (SR-003)
- [X] T003 Implement `mapSettleUiStatus`, `settlePrimaryAction`, `obligationLine`, `memberDisplayLabel`, `canStartSettleAttempt`, and `sanitizeSettleError` in `src/lib/settle-view.ts` per `specs/011-settle-view-ux/data-model.md` and `specs/011-settle-view-ux/research.md`
- [X] T004 Make T002 pass against `src/lib/settle-view.ts` in `tests/unit/settle-view.test.ts`

**Checkpoint**: Status/action map and You-copy helpers ready; user stories can proceed

---

## Phase 3: User Story 1 - Understand the month at a glance (Priority: P1) 🎯 MVP (view)

**Goal**: Settle household shows the selected UTC month (same `?month=` as dashboards), plain-language status, live and/or recorded lists with **You** copy, no Load step. Household dashboard “Settle month” opens that month.

**Independent Test**: Open settle with no query → current UTC month and readable status/lists. Open from household dashboard with a non-current month → same month in the address and view. Live amounts equal `getWhoOwesWhom`. Non-member denied. **Do not ship after this story alone** — Settle click feedback is US2.

### Tests for User Story 1 (MANDATORY — authz + money) ⚠️

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation.**
> Money assertions MUST be exact. Authz tests MUST prove denied cross-user access.

- [X] T005 [P] [US1] Extend `tests/unit/settle-layout.test.ts`: `app/(app)/households/[householdId]/settle/page.tsx` imports `MonthSwitcher` and reads `searchParams` `month`; does **not** render a Load control; passes `viewerUserId`; `src/components/SettlementPanel.tsx` does **not** import `MonthSwitcher`; `app/(app)/households/[householdId]/dashboard/page.tsx` “Settle month” href includes `month=`
- [X] T006 [US1] Integration tests in `tests/integration/settle-view.test.ts`: for a fixture household month, composing who-owes-whom + settlement GET yields live people/amounts equal to `getWhoOwesWhom` (exact `amountMinor` strings); unsettled month has no recorded payments; settled month lists GET settlement transfers exactly; non-member `getWhoOwesWhom` / `getSettlement` denied (SR-001, SR-002) (do not mark [P] — same file as later US2 cases)

### Implementation for User Story 1

- [X] T007 [P] [US1] Update `app/(app)/households/[householdId]/settle/page.tsx`: `requireUser`, membership `notFound` (same pattern as `app/(app)/households/[householdId]/dashboard/page.tsx`), parse `?month=` with `YearMonthSchema` defaulting to current UTC month, render `MonthSwitcher` on this **page** (not inside the panel) with `basePath=/households/{householdId}/settle`, pass `yearMonth`, `householdId`, and `viewerUserId={user.id}` into `SettlementPanel`. Helper copy can stay minimal until US3
- [X] T008 [P] [US1] Update “Settle month” `Link` in `app/(app)/households/[householdId]/dashboard/page.tsx` to `/households/{householdId}/settle?month={yearMonth}`
- [X] T009 [US1] Rewrite `src/components/SettlementPanel.tsx` to take `householdId`, `yearMonth`, and `viewerUserId`; auto-fetch `/api/v1/households/{id}/dashboard/who-owes-whom?yearMonth=` and GET `/api/v1/households/{id}/settlements/{yearMonth}` (treat not_found as not settled); use `src/lib/settle-view.ts` for status, lists, and You-copy (`viewerUserId`); show live list when not settled; recorded list when settled; both when out of date; empty/square state; **no Load**; **no** raw `YYYY-MM` text field; **no** `MonthSwitcher` in this file. Primary action until US2: **Settle** only when `not_settled`; **do not** render Re-settle or the old combined “Settle / re-settle” (FR-006). A first-time Settle POST without busy/success chrome is allowed; US2 adds feedback.
- [X] T010 [US1] Make T005 and T006 pass against `app/(app)/households/[householdId]/settle/page.tsx`, `app/(app)/households/[householdId]/dashboard/page.tsx`, and `src/components/SettlementPanel.tsx`

**Checkpoint**: US1 demoable for **month picture only** — status, lists, You-copy, shared `?month=`. Feedback and Re-settle rules are US2.

---

## Phase 4: User Story 2 - Clear feedback when settling (Priority: P1)

**Goal**: Settle shows busy then success or error; ignore double-clicks; Re-settle only when out of date, with confirmation that lists **live** obligations; settled+current has no action; feedback is tied to the month being settled

**Independent Test**: Settle a known month → busy, success, recorded list matches POST, Re-settle absent. Force failure (including nothing-to-settle) → error, retry. Out-of-date month → Re-settle confirm shows live amounts; cancel does not change `getSettlement`; confirm posts live picture. Double-click ignored while in flight.

### Tests for User Story 2 (MANDATORY — money + mutation feedback) ⚠️

- [X] T011 [US2] Extend `tests/integration/settle-view.test.ts`: after `settleHouseholdMonth`, status is active and recorded transfers equal POST amounts exactly (CR-003); `settlePrimaryAction('active')` is `none`; for a stale fixture, live obligations differ from recorded transfers and the confirmation list MUST use live amounts not recorded (FR-006, FR-013); **cancel** Re-settle leaves `getSettlement` unchanged (SC-006); `canStartSettleAttempt(true)` is false so a second click is ignored (SC-005); `sanitizeSettleError` on a payload containing another user’s email does not include that email (SR-003); rejected “nothing to settle” is failure not success (FR-008); existing `tests/integration/settlement.test.ts` remains the source of truth that POST math is unchanged (do not modify `src/server/services/settlement-service.ts`)

### Implementation for User Story 2

- [X] T012 [US2] Extend `src/components/SettlementPanel.tsx`: primary control **Settle** only when `not_settled`, **Re-settle** only when `out_of_date`, **absent** when `settled`; click Settle → if `canStartSettleAttempt` then busy (“Settling…”) and ignore further clicks until done (SC-005; do **not** add a 1-second timer test — FR-007/SC-002 one-second bound is manual smoke); success names `yearMonth` and shows recorded payments; failure uses `sanitizeSettleError` (SR-003) and re-enables; rejected empty-activity POST is error not success (FR-008); Re-settle opens in-page confirm listing **live** obligations (You-copy); cancel does not POST; confirm uses the same POST as Settle; keep `settlingYearMonth` / feedback `yearMonth` so month changes do not apply stale success/error (FR-007–FR-009)
- [X] T013 [US2] Make T011 pass; add a `tests/unit/settle-layout.test.ts` assertion that `src/components/SettlementPanel.tsx` contains Re-settle confirmation copy (live obligations) and does not use `window.confirm`

**Checkpoint**: US2 demoable — first settle has feedback; Re-settle is gated and confirmed; this plus US1 is the **shippable increment** for the spec

---

## Phase 5: User Story 3 - Copy and actions match the rest of household (Priority: P2)

**Goal**: Settle page intro explains default-account posting in everyday language; UI never shows `live` / `active` / `stale` or “pairwise”; amounts still match dashboard who-owes-whom

**Independent Test**: Read settle header without developer vocabulary; grep settle UI sources for forbidden tokens; side-by-side amounts with household dashboard for the same month.

### Tests for User Story 3

- [X] T014 [P] [US3] Extend `tests/unit/settle-layout.test.ts`: `app/(app)/households/[householdId]/settle/page.tsx` includes helper text about recording payments on members’ default accounts; `src/components/SettlementPanel.tsx` includes the visible labels `Not settled yet`, `Settled`, and `Out of date` as copy strings. Do **not** fail the file for `stale`/`active`/`live` used only as API mapping keys. Fail if user-facing copy contains `pairwise` or a status badge `Stale`/`Active`/`Live` (Settle page only; do not grep `WhoOwesWhomPanel.tsx`)

### Implementation for User Story 3

- [X] T015 [US3] Update helper/header copy in `app/(app)/households/[householdId]/settle/page.tsx` and status labels in `src/components/SettlementPanel.tsx` per `specs/011-settle-view-ux/contracts/settle-view-ui.md` (Not settled yet / Settled / Out of date). Do **not** change `src/components/WhoOwesWhomPanel.tsx` layout or its Live/Active/Stale badges
- [X] T016 [US3] Make T014 pass in `tests/unit/settle-layout.test.ts`

**Checkpoint**: US3 demoable — copy aligned; dashboard who-owes-whom widget unchanged

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Regression on settlement math; quickstart

- [X] T017 [P] Confirm `src/server/services/settlement-service.ts` and `src/server/domain/settlement.ts` have **no** formula changes; `tests/integration/settlement.test.ts` still passes
- [X] T018 Run `specs/011-settle-view-ux/quickstart.md` automated checks: `tests/unit/settle-view.test.ts`, `tests/unit/settle-layout.test.ts`, `tests/integration/settle-view.test.ts`, `tests/integration/settlement.test.ts`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS all user stories
- **User Stories (Phase 3–5)**: All depend on Foundational; sequential P1 order because US1 and US2 both edit `SettlementPanel.tsx`
- **Polish (Phase 6)**: Depends on desired stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: After Foundational — month picture, lists, `?month=`
- **User Story 2 (P1)**: After US1 — same `SettlementPanel.tsx` (T011 same integration file as T006)
- **User Story 3 (P2)**: After US1 copy surfaces exist; can overlap US2 if only `settle/page.tsx` helper text (T015 panel labels wait until US2 status UI exists)

### Within Each User Story

- Tests MUST be written and FAIL before implementation
- Pure helpers before panel
- Page month + dashboard link before or in parallel with panel (different files)
- Story complete before moving to next when sharing `SettlementPanel.tsx`

### Parallel Opportunities

- T001 // T002 (layout smoke vs unit helpers)
- T007 // T008 (settle page vs dashboard link)
- T014 // T017 in polish vs US3 tests

---

## Parallel Example: User Story 1

```bash
# After T004:
Task: "Layout tests in tests/unit/settle-layout.test.ts"
Task: "Settle page ?month= + membership in app/(app)/households/[householdId]/settle/page.tsx"
Task: "Dashboard Settle month href in app/(app)/households/[householdId]/dashboard/page.tsx"
# Then sequential (same panel file):
Task: "Rewrite SettlementPanel.tsx"
Task: "Make T005/T006 pass"
```

---

## Implementation Strategy

### MVP First (User Story 1 + User Story 2)

1. Complete Phase 1–2 (helpers)
2. Complete Phase 3 (readable month view) — **not** a shippable settle flow
3. Complete Phase 4 (Settle/Re-settle feedback) — **this is the shippable increment**
4. Phase 5 copy polish
5. Phase 6 quickstart + settlement regression

### Incremental Delivery

1. Setup + Foundational → status/You helpers
2. US1 → month control, lists, dashboard link
3. US2 → busy/success/error, Re-settle confirm
4. US3 → everyday copy
5. Polish → existing settlement tests + quickstart

### Parallel Team Strategy

Prefer one implementer sequential US1 → US2 on `SettlementPanel.tsx`. Dashboard link (T008) can proceed in parallel with settle page (T007).

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story
- No Prisma migration; no new packages; no new HTTP routes
- Verify tests fail before implementing
- Suggested shippable increment: US1 + US2. Do **not** ship after US1 — Settle click feedback is the original request
- Do not change settlement calculation or default-account posting (FR-010)
- FR-004 vs CR-002 and FR-006 vs FR-013 are intentional (behavior vs exactness); do not merge them away
- FR-007 “within 1 second” is manual smoke (quickstart); automated coverage is in-flight/busy state (SC-005 unit)
