---
description: "Task list for Default Categories"
---

# Tasks: Default Categories

**Input**: Design documents from `/specs/014-default-categories/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Mandatory for authz (Tracker constitution SR-001–SR-003). Plan requires catalog/ensure/integration coverage including soft-archive and concurrent ensure. No money math in this feature.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Fullstack Next.js at repo root per plan.md: `app/`, `src/`, `prisma/`, `tests/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Align contract smoke with the planned API/UI surfaces

- [ ] T001 [P] Add contract smoke in `tests/unit/default-categories-layout.test.ts` asserting `specs/014-default-categories/contracts/categories-api.md` names `GET/POST /api/v1/categories`, `PATCH /api/v1/categories/{categoryId}`, soft-archive via `archived`, and `specs/014-default-categories/contracts/category-help-ui.md` requires on-demand (not always-on) help

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema, starter catalog constants, ensure algorithm, serialize/DTO — required before any story UI/API polish

**⚠️ CRITICAL**: No user story work begins until this phase is complete

- [ ] T002 [P] Add failing unit tests in `tests/unit/default-categories.test.ts` for the starter catalog: exactly 18 entries; names/kinds match FR-003; **every** `helpText` is non-empty; Subscriptions helpText covers software/SaaS/tools; Utilities helpText covers utilities and VPS/hosting/server intents (FR-003a, SC-007 data side)
- [ ] T003 [P] Add failing unit/service tests in `tests/unit/ensure-starter-categories.test.ts` for `ensureStarterCategories`: flag null + 0 **total** category rows (including archived) → insert 18 and set flag; flag null + existing rows (active or archived) → set flag only; flag set + 0 active → no insert (empty-by-choice)
- [ ] T004 Add nullable `Category.helpText` (`String?`) and nullable `User.defaultCategoriesProvisionedAt` (`DateTime?`) in `prisma/schema.prisma`; add a partial unique index on `(userId, name, kind)` WHERE `archivedAt IS NULL` (migration SQL as needed); generate Prisma migration
- [ ] T005 Implement starter catalog constant (18 `{ name, kind, helpText }` with non-empty help) in `src/server/domain/default-categories.ts` per FR-003 / FR-003a and [data-model.md](./data-model.md)
- [ ] T006 Implement `ensureStarterCategories(userId)` in `src/server/services/category-service.ts` per [data-model.md](./data-model.md): serialize concurrent calls (e.g. lock user row in a transaction); count **all** category rows; insert only when count is 0 and flag is null; skip active name+kind collisions; set `defaultCategoriesProvisionedAt`
- [ ] T007 Call `ensureStarterCategories` **only** at the start of `listCategories` in `src/server/services/category-service.ts` (covers `GET /api/v1/categories`, `app/(app)/settings/categories/page.tsx`, `app/(app)/settings/recurring/page.tsx`, `app/(app)/dashboard/page.tsx`). Do not seed from `app/api/v1/households/.../members/.../categories`
- [ ] T008 Extend `serializeCategory` in `src/server/api/serialize.ts` and `ApiCategory` in `src/lib/api-client.ts` to include `helpText: string | null`
- [ ] T009 Make T002 and T003 pass against `src/server/domain/default-categories.ts` and `src/server/services/category-service.ts`

**Checkpoint**: Schema + ensure + catalog ready; stories can add API/UI on top

---

## Phase 3: User Story 1 - Ready to Categorize on First Use (Priority: P1) 🎯 MVP

**Goal**: A never-provisioned user with no category rows gets all 18 starters on first category list / Add Transaction path and can record a transaction without creating categories first.

**Independent Test**: New user → GET categories returns 18 starters; expense can be created with one of them; second GET does not duplicate.

### Tests for User Story 1 (MANDATORY — authz) ⚠️

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation.**
> Authz tests MUST prove denied cross-user access.

- [ ] T010 [P] [US1] Integration tests in `tests/integration/default-categories.test.ts`: new empty user — first `listCategories` / GET yields 18 FR-003 names; second call still 18 (no duplicates); **create an expense transaction using a seeded starter category id** (SC-002); user A cannot list user B’s categories (SR-001, SR-002)
- [ ] T011 [P] [US1] Extend `tests/integration/default-categories.test.ts`: unauthenticated GET `/api/v1/categories` remains 401; concurrent `ensureStarterCategories` / parallel list for the same new user does not create duplicate active name+kind rows (FR-007)

### Implementation for User Story 1

- [ ] T012 [US1] Update `GET` in `app/api/v1/categories/route.ts` so listing goes through `listCategories` (ensure + serialize with `helpText`) per [contracts/categories-api.md](./contracts/categories-api.md)
- [ ] T013 [US1] Confirm RSC category loads already use `listCategories` in `app/(app)/settings/categories/page.tsx`, `app/(app)/settings/recurring/page.tsx`, and `app/(app)/dashboard/page.tsx` (fix any direct Prisma category queries that bypass ensure)
- [ ] T014 [US1] Make T010 and T011 pass

**Checkpoint**: Empty new users are ready to categorize (MVP)

---

## Phase 4: User Story 2 - Defaults Behave Like Normal Categories + Help Text + Archive (Priority: P2)

**Goal**: Starters behave like personal categories; optional helpText; create/edit/rename; soft-archive; on-demand reveal in settings and transaction pickers.

**Independent Test**: Create custom category with helpText; PATCH rename/helpText; soft-archive a starter; reveal help on demand; archived category leaves active list/picker.

### Tests for User Story 2 (MANDATORY — authz) ⚠️

- [ ] T015 [P] [US2] Integration tests in `tests/integration/default-categories.test.ts`: POST create with optional `helpText`; PATCH own category name/`helpText` (including clear); PATCH `archived: true` removes from subsequent GET list; PATCH another user’s categoryId is denied/not found; GET returns `helpText`
- [ ] T016 [P] [US2] Extend `tests/unit/default-categories-layout.test.ts` that `src/components/CategorySettings.tsx` and `src/components/AddTransactionDialog.tsx` implement on-demand help (info affordance), do not always render help under every category name, and settings exposes an archive control per [contracts/category-help-ui.md](./contracts/category-help-ui.md)

### Implementation for User Story 2

- [ ] T017 [US2] Extend `createCategory` in `src/server/services/category-service.ts` to accept optional `helpText` (sanitize via existing helpers); reject active name+kind conflicts; update POST body Zod in `app/api/v1/categories/route.ts`
- [ ] T018 [US2] Add `updateCategory` in `src/server/services/category-service.ts` and `PATCH` handler in `app/api/v1/categories/[categoryId]/route.ts` (owner-only; optional `name`, `helpText`, `archived: true` soft-archive) per [contracts/categories-api.md](./contracts/categories-api.md)
- [ ] T019 [US2] Update `src/components/CategorySettings.tsx`: optional help on create; per-row on-demand help; edit/clear help and rename via PATCH; soft-archive control that calls PATCH `archived: true`
- [ ] T020 [P] [US2] Update `src/components/AddTransactionDialog.tsx` and `src/components/EditTransactionDialog.tsx` with on-demand help for the selected/focused category when `helpText` is present (active categories only)
- [ ] T021 [US2] Make T015 and T016 pass

**Checkpoint**: Help text, rename, soft-archive, and normal category management work for starters and customs

---

## Phase 5: User Story 3 - Existing Empty Accounts Also Get Unblocked (Priority: P3)

**Goal**: Existing users with zero category rows who were never provisioned get the catalog once; users who already had rows are flag-only; empty-by-choice after provision does not re-seed.

**Independent Test**: Pre-feature user with categories → count unchanged, flag set; empty never-provisioned → seed once; provision then soft-archive all → stay empty on next ensure.

### Tests for User Story 3 (MANDATORY — ensure matrix / authz adjacent) ⚠️

- [ ] T022 [US3] Extend `tests/integration/default-categories.test.ts`: user with pre-existing category rows — ensure sets `defaultCategoriesProvisionedAt` without inserting the 18; after provision, soft-archive all active categories then ensure again — still no new inserts (no re-seed)

### Implementation for User Story 3

- [ ] T023 [US3] Verify/adjust `ensureStarterCategories` in `src/server/services/category-service.ts` so US3 cases match [data-model.md](./data-model.md) (all-rows count, flag-only path, empty-by-choice); no separate public seed endpoint
- [ ] T024 [US3] Make T022 pass

**Checkpoint**: Backfill and no-re-seed behavior locked in

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Quickstart validation and regression safety

- [ ] T025 [P] Run `specs/014-default-categories/quickstart.md` automated Vitest commands and fix failures
- [ ] T026 [P] Confirm existing category/transaction suites still pass (`pnpm exec vitest run` for relevant category/transaction integration tests); no split/settle math changes
- [ ] T027 [P] Sanitize review: starter `helpText` and user-supplied helpText use the same trust-boundary helpers as other free text in `src/server/api/sanitize.ts` / `category-service.ts`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Setup — **BLOCKS** all user stories
- **User Story 1 (Phase 3)**: Depends on Foundational — MVP
- **User Story 2 (Phase 4)**: Depends on Foundational; builds on US1 list/serialize path
- **User Story 3 (Phase 5)**: Depends on Foundational ensure (and soft-archive from US2 for the archive-all case)
- **Polish (Phase 6)**: Depends on desired stories complete

### User Story Dependencies

- **US1 (P1)**: After Foundational — no dependency on US2/US3
- **US2 (P2)**: After Foundational — needs serialize/`helpText` field from Phase 2
- **US3 (P3)**: After Foundational; T022 soft-archive-all path ideally after T018

### Parallel Opportunities

- T002 || T003
- T010 || T011
- T015 || T016
- T020 after T018 (picker UI || settings)
- T025 || T026 || T027

---

## Parallel Example: User Story 1

```bash
# After foundational ensure works:
Task: "Integration tests new-user seed + SC-002 expense + authz in tests/integration/default-categories.test.ts"
Task: "401 + concurrent ensure no duplicates in tests/integration/default-categories.test.ts"
```

---

## Parallel Example: User Story 2

```bash
# After PATCH route exists:
Task: "On-demand help + archive in src/components/CategorySettings.tsx"
Task: "On-demand help in src/components/AddTransactionDialog.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (schema, catalog, ensure, serialize)
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: New user gets 18 categories and can add a transaction
5. Demo if ready

### Incremental Delivery

1. Setup + Foundational → ensure works in tests
2. US1 → ready-to-track MVP
3. US2 → help text + rename + soft-archive UX
4. US3 → backfill / no-re-seed locks
5. Polish → quickstart green

---

## Notes

- [P] = different files, no incomplete-task dependencies
- Soft-archive is in scope (FR-014); hard delete is not
- Do not add Software & hosting starter names — help text only
- No public seed endpoint
- Commit after each task or logical group
