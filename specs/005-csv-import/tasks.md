# Tasks: CSV Transaction Import

**Input**: Design documents from `/specs/005-csv-import/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Tests**: Mandatory for money parsing (exact minor units), Wer/authz boundaries, preview no-writes, and transfer balance neutrality (constitution II/IV).

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- Single project at repository root: `src/`, `app/`, `tests/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Align schemas/DTOs with the import contract before parse/service work

- [X] T001 Review [contracts/openapi.yaml](./contracts/openapi.yaml) and add Zod DTOs for import report/row results in `src/lib/schemas.ts`
- [X] T002 [P] Add sample fixtures `tests/fixtures/csv-import-sample.csv` (comma) and `tests/fixtures/csv-import-sample-semi.csv` (semicolon) matching the German column set (multi-Wer, transfer pair, Geteilt flags, trailing empty columns)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Pure parse module used by preview/confirm and all stories

**⚠️ CRITICAL**: No user story API/UI work depends on incomplete parse foundations

- [X] T003 Implement delimiter auto-detect (`,` / `;`), required header validation, trailing-empty-column ignore, and row splitting in `src/server/domain/csv-import.ts`
- [X] T004 Implement German Betrag → signed `bigint` minor units and `DD.MM.YYYY` → UTC calendar day in `src/server/domain/csv-import.ts` (no float money); zero amount → `failed`
- [X] T005 [P] Add failing-first unit tests in `tests/unit/csv-import.test.ts` for delimiter `,`/`;`, headers, trailing empties (FR-001a), Betrag exact cents, dates, and zero-amount → failed

**Checkpoint**: Pure parse covers format contract; unit tests green for T003–T004

---

## Phase 3: User Story 1 - Import Compatible CSV into My Ledger (Priority: P1) 🎯 MVP

**Goal**: Preview-then-confirm import creates income/expense rows for Wer-matching lines with exact amounts/dates and a clear report.

**Independent Test**: Preview sample fixture shows projected creates/skips with zero DB writes; confirm creates only matching-Wer transactions; report counts match.

### Tests for User Story 1 (MANDATORY — money + authz) ⚠️

- [X] T006 [P] [US1] Unit tests for Wer identity match (display name; email fallback) vs skip, empty-title → failed, and missing name+email → whole-upload setup error in `tests/unit/csv-import.test.ts`
- [X] T007 [P] [US1] Integration test: preview creates no Account/Category/Transaction rows in `tests/integration/csv-import.test.ts`
- [X] T008 [P] [US1] Contract tests for `POST /api/v1/imports/preview` and `POST /api/v1/imports/confirm` shapes (row `status` enums aligned with OpenAPI) in `tests/contract/imports.test.ts`

### Implementation for User Story 1

- [X] T009 [US1] Build preview plan builder (eligible rows → create_transaction / skip / fail; counts; project accountsToCreate/categoriesToCreate without I/O) in `src/server/domain/csv-import.ts`
- [X] T010 [US1] Implement `previewCsvImport` / `confirmCsvImport` in `src/server/services/import-service.ts` (confirm re-parses; creates via existing transaction service; **resolve existing accounts/categories by name / name+kind only — fail row if missing**; do **not** auto-create yet)
- [X] T011 [US1] Add `app/api/v1/imports/preview/route.ts` and `app/api/v1/imports/confirm/route.ts` (session-gated multipart `file`; error bodies MUST NOT include full CSV — SR-003)
- [X] T012 [US1] Add `src/components/CsvImportPanel.tsx` and wire Settings entry in `app/(app)/settings/import/page.tsx` (and link from `app/(app)/settings/page.tsx`): upload → preview report → confirm/cancel
- [X] T013 [US1] Integration test: with **pre-seeded** matching accounts/categories, confirm imports Wer-matching rows with exact `amountMinor` / date in `tests/integration/csv-import.test.ts`

**Checkpoint**: MVP — user can preview and confirm personal (non-transfer) rows when accounts/categories already exist

---

## Phase 4: User Story 2 - Accounts, Categories, Ownership, Sharing (Priority: P2)

**Goal**: Name-resolve/auto-create accounts & categories on confirm; Geteilt + household selection; never write other users’ ledgers.

**Independent Test**: Missing account/category appear only after confirm; foreign Wer skipped; Geteilt TRUE without household fails; with valid household tags; bad householdId → 403.

### Tests for User Story 2

- [X] T014 [P] [US2] Integration tests for auto-create account/category on confirm only (not preview), Wer skip, Geteilt household tag / missing household → failed, non-member householdId 403, and Geteilt ignored on transfer pairs in `tests/integration/csv-import.test.ts`

### Implementation for User Story 2

- [X] T015 [US2] Extend `src/server/services/import-service.ts` confirm path to **auto-create** missing importer accounts/categories (EUR/`€`, kind from sign; category match by name+kind) when resolve misses; never on preview
- [X] T016 [US2] Enforce Geteilt + `householdId` membership checks and household tagging **only** on `create_transaction` in `src/server/services/import-service.ts`; surface household selector in `src/components/CsvImportPanel.tsx`; ignore Geteilt for transfers
- [X] T017 [US2] Ensure SR-001/SR-003: no path creates data for non-matching Wer; assert error responses omit full CSV body in `tests/integration/csv-import.test.ts`

**Checkpoint**: Mapping and sharing rules match FR-005–FR-007 / SR-001–SR-003

---

## Phase 5: User Story 3 - Same-Person Transfer Pairs (Priority: P3)

**Goal**: Opposite-signed same Titel/Datum/abs-amount different Accounts import as one balance-neutral transfer.

**Independent Test**: Sample transfer pairs → one transfer; unpaired Transfer expense still imports; balances net zero.

### Tests for User Story 3 (MANDATORY — money) ⚠️

- [X] T018 [P] [US3] Unit tests for pairing / unpaired Transfer rows in `tests/unit/csv-import.test.ts`
- [X] T019 [P] [US3] Integration test: confirm transfer pair is balance-neutral via existing transfer path in `tests/integration/csv-import.test.ts`

### Implementation for User Story 3

- [X] T020 [US3] Implement transfer-pair detection in preview plan inside `src/server/domain/csv-import.ts` (same title, date, abs amount, opposite signs, different accounts, eligible Wer)
- [X] T021 [US3] On confirm, create pairs via `createTransfer` in `src/server/services/import-service.ts`; unpaired rows remain income/expense via `createTransaction`
- [X] T022 [US3] Show transfer pairing in preview/final row statuses in `src/components/CsvImportPanel.tsx` (e.g. paired line reference)

**Checkpoint**: Transfers do not inflate cashflow; CR-002 holds

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Limits, UX, docs status

- [X] T023 Enforce documented max rows / file size with clear errors in `src/server/services/import-service.ts`
- [X] T024 [P] Run quickstart validation from `specs/005-csv-import/quickstart.md` (unit + integration + contract)
- [X] T025 [P] Manual smoke: cancel after preview leaves DB unchanged; semicolon-delimited file works
- [X] T026 Update feature status in `specs/005-csv-import/spec.md` from Draft to Implemented when done

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Start immediately
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS stories
- **US1 (Phase 3)**: Depends on Foundational — MVP
- **US2 (Phase 4)**: Depends on US1 preview/confirm service + routes
- **US3 (Phase 5)**: Depends on US1 parse/service; can follow or overlap US2 after T010
- **Polish (Phase 6)**: After desired stories

### User Story Dependencies

- **US1 (P1)**: After Foundational
- **US2 (P2)**: After US1 service/API exist
- **US3 (P3)**: After preview plan builder (T009); uses confirm path from US1

### Within Each User Story

- Tests MUST be written to fail before implementation where practical
- Domain parse before service before routes before UI
- Preview no-write invariant before confirm writes

### Parallel Opportunities

- T001 / T002 in Setup
- T006 / T007 / T008 test authoring in parallel
- T014 / T018 / T019 tests in parallel once foundations exist
- T024 / T025 polish in parallel

---

## Parallel Example: User Story 1

```bash
Task: "Unit tests for Wer filter in tests/unit/csv-import.test.ts"
Task: "Integration test preview no-writes in tests/integration/csv-import.test.ts"
Task: "Contract tests in tests/contract/imports.test.ts"

# Then implement:
Task: "preview/confirm in src/server/services/import-service.ts"
Task: "API routes under app/api/v1/imports/"
Task: "CsvImportPanel + settings page"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1–2 (schemas, fixture, pure parse + unit tests)
2. Phase 3 (preview/confirm for personal txs + Settings UI)
3. **STOP and VALIDATE** with fixture (no transfers / Geteilt yet acceptable if skipped/failed clearly)

### Incremental Delivery

1. Setup + Foundational  
2. US1 → MVP import  
3. US2 → accounts/categories/household  
4. US3 → transfer pairs  
5. Polish / limits / status  

### Parallel Team Strategy

- Dev A: domain parse + unit tests  
- Dev B: import-service + API (after T009)  
- Dev C: CsvImportPanel UI  

---

## Notes

- Confirm always re-parses the uploaded file (no preview session store)
- Never create accounts/categories on preview
- Never write another user’s ledger (Wer filter is hard)
- No dedupe in v1 — re-import duplicates
- Commit via `/speckit-git-commit` when ready
