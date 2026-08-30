---
description: "Task list for Recurring Settings UX, Editing & Transfers"
---

# Tasks: Recurring Settings UX, Editing & Transfers

**Input**: Design documents from `/specs/016-recurring-settings-improvements/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Mandatory per Tracker constitution — create/edit authz including pause/delete denial (SR-001/SC-006/FR-013), exact amounts on patch and transfer generation (CR-003/CR-001/CR-002), past-transaction immutability (SC-002), archived-link validation on edit, and integration coverage per plan.

**Organization**: Tasks grouped by user story for independent implementation and testing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: User story label (US1, US2, US3, US4)
- Include exact file paths in descriptions

## Path Conventions

Fullstack Next.js at repo root per plan.md: `app/`, `src/`, `prisma/`, `tests/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Contract alignment and test scaffolding before UI/service work

- [ ] T001 [P] Merge [contracts/recurring-api-delta.yaml](./contracts/recurring-api-delta.yaml) into `specs/002-dashboard-household-recurring/contracts/openapi.yaml` (`kind: transfer`, nullable `categoryId`, `transferToAccountId`; patch rejection notes)
- [ ] T002 [P] Create empty failing integration suite `tests/integration/recurring-settings.test.ts` with `describe.skipIf(!hasDb)` scaffold and shared helpers from `tests/integration/helpers.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Server patch guards and shared types — blocks all user stories

**⚠️ CRITICAL**: No user story work begins until this phase is complete

- [ ] T003 Reject `householdId` change on patch in `patchRecurringDefinition()` in `src/server/services/recurring-service.ts` (validation_error when stored value differs; per clarify session)
- [ ] T004 [P] Reject explicit `kind` change on patch in `src/server/services/recurring-service.ts` (ignore or 400 if body attempts kind mutation)
- [ ] T005 [P] Extend `ApiRecurringDefinition` in `src/lib/api-client.ts` for pre-migration types: keep `kind: "income" | "expense"` only; add nullable `categoryId` if not already present. **Do not** add `transfer` or `transferToAccountId` until after T026 (see T029)

**Checkpoint**: Patch invariants enforced; client types ready for income/expense dialog

---

## Phase 3: User Story 1 - Edit an Existing Recurring Rule (Priority: P1) 🎯 MVP

**Goal**: Authorized users **add and edit** recurring rules via modal only (no inline form); changes apply to future generations only; owner reassignment allowed; scope/kind locked on edit.

**Independent Test**: Create recurring expense via **Add rule** modal, generate one occurrence, edit amount/title, regenerate — old tx unchanged, new tx uses updated values (SC-001, SC-002).

### Tests for User Story 1 (MANDATORY — authz + immutability) ⚠️

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation.**

- [ ] T006 [P] [US1] Integration tests in `tests/integration/recurring-settings.test.ts`: POST create via API → list reflects new rule; patch title/amount → list reflects change within one save (SC-001); past `RecurringOccurrence` transaction unchanged (SC-002); patched `amountMinor` matches exact decimal-to-minor conversion on definition and next generated tx (CR-003)
- [ ] T007 [P] [US1] Extend `tests/integration/recurring-settings.test.ts`: household expense owner reassignment on patch succeeds; unauthorized user patch/pause/delete → forbidden with no mutation (SC-006, SR-001, FR-013)
- [ ] T008 [P] [US1] Extend `tests/integration/recurring-settings.test.ts`: patch with changed `householdId` → validation_error; patch with archived account or category → validation_error with clear message (edge case); paused rule stays paused after edit (FR-001 edge cases)

### Implementation for User Story 1

- [ ] T009 [US1] Create `src/components/RecurringRuleDialog.tsx` with add/edit modes per [contracts/recurring-settings-ui.md](./contracts/recurring-settings-ui.md): dialog shell (overlay, focus trap, `aria-modal`, `aria-labelledby`), expense/income fields, kind/household **read-only when editing**; create mode supports POST
- [ ] T010 [US1] Wire **Add rule** header button and **Edit** row action in `src/components/RecurringSettings.tsx` to open `RecurringRuleDialog` (empty or prefilled); **POST** on create, **PATCH** `/api/v1/recurring/{id}` on save; refresh list on success; **remove inline add form** below list (FR-006, FR-006a)
- [ ] T011 [US1] Make T006–T008 pass (add + edit flow end-to-end via service or route as appropriate); reject patch linking archived account or category with clear validation_error (server + dialog save path)

**Checkpoint**: Users can add and edit income/expense rules via modal only; past txs immutable

---

## Phase 4: User Story 2 - Description on Recurring Rules (Priority: P1)

**Goal**: Optional description on create/edit; muted truncated line in list; copied to generated transactions.

**Independent Test**: Add rule with description → list shows secondary line; `runAllDueRecurring` creates tx with same description.

### Tests for User Story 2 (MANDATORY) ⚠️

- [ ] T012 [P] [US2] Integration tests in `tests/integration/recurring-settings.test.ts`: create with description → serialized in GET list; clear on edit → future gen has null description; max-length description preserved (FR-004)
- [ ] T013 [P] [US2] Extend `tests/integration/recurring-settings.test.ts`: after `runAllDueRecurring()`, generated transaction `description` matches rule (FR-004)

### Implementation for User Story 2

- [ ] T014 [US2] Add optional description textarea to `src/components/RecurringRuleDialog.tsx` (create + edit); include in POST/PATCH body
- [ ] T015 [US2] Render description as muted `truncate` secondary line per row in `src/components/RecurringSettings.tsx` when non-null (FR-005)
- [ ] T016 [US2] Make T012–T013 pass

**Checkpoint**: Description visible in UI and ledger for new generations

---

## Phase 5: User Story 3 - Consistent Recurring Settings Layout (Priority: P2)

**Goal**: Full-width list with grid-aligned actions; no inline form; corrected scheduler help text.

**Independent Test**: 10 fixture rules at 1280px — action column aligned (SC-004); no persistent form below list.

### Tests for User Story 3 ⚠️

- [ ] T017 [P] [US3] Unit/layout test in `tests/unit/recurring-settings-layout.test.ts`: `RecurringSettings` uses grid row structure with dedicated actions column; no bottom `<form>` for add rule; header **Add rule** button present (SC-004 / FR-006a); `RecurringRuleDialog` exposes `aria-modal` and labelled title when open (dialog a11y)
- [ ] T018 [P] [US3] Extend `tests/unit/recurring-settings-layout.test.ts`: assert help copy does not mention dashboard trigger (FR-008)

### Implementation for User Story 3

- [ ] T019 [US3] Refactor list rows in `src/components/RecurringSettings.tsx` to CSS grid (`grid-cols-[1fr_auto]`, `min-w-0`, fixed action column) per [contracts/recurring-settings-ui.md](./contracts/recurring-settings-ui.md); title/warning/description truncation without breaking alignment (FR-007)
- [ ] T020 [US3] Verify modal-only create survives grid refactor: header **Add rule** remains visible and functional after T019 layout changes (regression guard for FR-006 / FR-006a — inline form removed in US1 T010)
- [ ] T021 [US3] Update introductory help text in `src/components/RecurringSettings.tsx` to reference background scheduler, not dashboard load (FR-008)
- [ ] T022 [US3] Make T017–T018 pass

**Checkpoint**: Desktop list scannable; modal-only create/edit

---

## Phase 6: User Story 4 - Recurring Transfers (Priority: P2)

**Goal**: Personal same-currency recurring transfers via unified modal; scheduler generates transfer txs; excluded from income/expense totals.

**Independent Test**: Create transfer rule → one generated transfer tx; balances net-zero across accounts; cashflow unchanged (SC-005, CR-001/CR-002).

### Tests for User Story 4 (MANDATORY — money math) ⚠️

- [ ] T023 [P] [US4] Integration tests in `tests/integration/recurring-settings.test.ts`: create transfer rule via service/API → rejects same from/to and cross-currency (FR-011); create with another user's account id → forbidden (SR-002)
- [ ] T024 [P] [US4] Extend `tests/integration/recurring-scheduler.test.ts`: due transfer def → `runAllDueRecurring` creates one `type: transfer` tx; from/to balances delta exact; personal cashflow/Sankey totals exclude amount as income or expense (CR-001, CR-002, FR-010, US4 scenario 3)
- [ ] T025 [P] [US4] Extend `tests/integration/recurring-scheduler.test.ts`: archived from or to account → `generationWarning`, no tx (edge case); paused transfer def → no tx; deleted transfer def → skipped (FR-012)
- [ ] T035 [P] [US4] Extend `tests/integration/recurring-settings.test.ts`: patch transfer amount and from/to accounts → only future generated transfer uses new values; past occurrence unchanged (US4 scenario 6, FR-012)

### Implementation for User Story 4

- [ ] T026 [US4] Prisma migration in `prisma/schema.prisma`: add `RecurringDefinitionKind` enum (`income`, `expense`, `transfer`); migrate `RecurringDefinition.kind`; nullable `categoryId`; add `transferToAccountId` FK — per [data-model.md](./data-model.md)
- [ ] T027 [US4] Extend `createRecurringDefinition` / `patchRecurringDefinition` in `src/server/services/recurring-service.ts` for `kind: transfer` validation (personal only, from/to accounts, no category/household)
- [ ] T028 [US4] Extend `processDueMonthsForDefinition()` in `src/server/services/recurring-service.ts`: transfer branch creates transfer-shaped transaction; extend `archivedLinkWarning()` for both account legs
- [ ] T029 [P] [US4] Update `serializeRecurring` in `src/server/api/serialize.ts` and route handlers in `app/api/v1/recurring/route.ts` and `app/api/v1/recurring/[definitionId]/route.ts` for transfer create/patch; extend `ApiRecurringDefinition` in `src/lib/api-client.ts` with `kind: "transfer"` and `transferToAccountId` (post-T026 types — completes deferred portion of T005)
- [ ] T030 [US4] Add **Transfer** kind tab to `src/components/RecurringRuleDialog.tsx` (from/to accounts, hide household/category); list row shows transfer metadata in `src/components/RecurringSettings.tsx`
- [ ] T031 [US4] Make T023–T025 and T035 pass

**Checkpoint**: Recurring transfers work end-to-end with scheduler

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Contract smoke, regression, quickstart validation

- [ ] T032 [P] Extend `tests/contract/openapi-smoke.test.ts` to assert OpenAPI documents `transfer` kind and `transferToAccountId` on recurring schemas
- [ ] T033 [P] Run regression: `tests/integration/household-proxy-recurring.test.ts` and existing `tests/integration/recurring-scheduler.test.ts` income/expense cases still pass after schema migration
- [ ] T034 Run full validation from [quickstart.md](./quickstart.md) (unit layout, integration suite, manual modal smoke, SC-003 timed walkthrough §8, `pnpm recurring:run` optional)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Setup — **blocks all user stories**
- **US1 (Phase 3)**: Depends on Foundational — introduces `RecurringRuleDialog` + modal add/edit (removes inline form)
- **US2 (Phase 4)**: Depends on US1 dialog shell (same component)
- **US3 (Phase 5)**: Depends on US1 modal create/edit; layout grid refactor must not regress modal-only flow
- **US4 (Phase 6)**: Depends on Foundational + US1 dialog (transfer tab); schema blocks generation tests T024–T025, T035
- **Polish (Phase 7)**: Depends on US1–US4

### User Story Dependencies

```text
Foundational → US1 (modal add/edit) → US2 (description) → US3 (layout polish)
                              ↘
                               US4 (transfers) — needs US1 dialog + schema T026
```

- **US1 (P1)**: MVP — modal add/edit for income/expense (no transfer kind yet)
- **US2 (P1)**: Adds description to US1 dialog + list
- **US3 (P2)**: Layout/help; guards modal-only create after grid refactor (inline form removed in US1)
- **US4 (P2)**: Schema + transfer generation + third tab

### Parallel Opportunities

- T001 ∥ T002 (Setup)
- T004 ∥ T003 (Foundational, different concerns — T003 before US1 tests)
- T006 ∥ T007 ∥ T008 (US1 tests, same file — sequential authoring ok)
- T012 ∥ T013 (US2 tests, same file)
- T017 ∥ T018 (US3 unit tests, same file)
- T023 ∥ T024 ∥ T025 ∥ T035 (US4 tests, two files)
- T029 ∥ T030 after T027–T028 (routes ∥ UI)
- T032 ∥ T033 (Polish)

---

## Parallel Example: User Story 1

```bash
# Failing tests first:
tests/integration/recurring-settings.test.ts  # T006–T008

# Then dialog + list wiring (add + edit, remove inline form):
src/components/RecurringRuleDialog.tsx       # T009
src/components/RecurringSettings.tsx         # T010
```

---

## Implementation Strategy

### MVP First (US1 + US2)

1. Phase 1 Setup + Phase 2 Foundational
2. Phase 3 US1 — modal add/edit + patch (FR-006/FR-006a satisfied for income/expense)
3. Phase 4 US2 — description field + list line
4. **STOP and VALIDATE** — quickstart steps 2–4 + §8 SC-003 walkthrough (add/edit + description)
5. Phase 5 US3 — layout polish (grid alignment; verify modal create still works)
6. Phase 6 US4 — transfers
7. Phase 7 Polish

### Incremental Delivery

| Increment | Delivers | Validate |
|-----------|----------|----------|
| Foundational + US1 | Modal add/edit recurring rules | `pnpm test:integration tests/integration/recurring-settings.test.ts` (create + edit + authz + CR-003) |
| + US2 | Descriptions | description + generation assertions |
| + US3 | Layout + help text | `pnpm test:unit tests/unit/recurring-settings-layout.test.ts` |
| + US4 | Recurring transfers | scheduler transfer tests + T035 edit + pause/delete skip |

---

## Notes

- Total tasks: **35** (T001–T034, T035)
- US1: **6** | US2: **5** | US3: **6** | US4: **10** | Setup/Foundational/Polish: **8**
- `RecurringRuleDialog.tsx` is shared across US1–US4; implement incrementally (edit → description → transfer tab)
- Do not retroactively change generated transactions on patch (SC-002) — service already updates definition only; tests guard regression
- Transfer generation reuses 015 scheduler; no CronJob changes in this feature
