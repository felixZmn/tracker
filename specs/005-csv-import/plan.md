# Implementation Plan: CSV Transaction Import

**Branch**: `005-csv-import` | **Date**: 2026-08-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/005-csv-import/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Add a signed-in CSV import for the German export column set (Titel…Geteilt): auto-detect `,`/`;`, parse euro amounts into integer minor units, filter rows by Wer = current user’s display name, preview-then-confirm with no side effects until confirm, auto-create missing personal accounts/categories on confirm only, pair opposite-signed same-day same-title rows as own-account transfers via existing transfer service, and optionally household-tag Geteilt=TRUE rows when a household is selected. Money math and authz stay server-side.

## Technical Context

**Language/Version**: TypeScript 5.x / Node.js 22 LTS (unchanged)

**Primary Dependencies**: Next.js 15 App Router, Auth.js session, Zod, Prisma; CSV parsing via small pure helper (no float money libs); reuse `createTransaction` / `createTransfer` / account & category services

**Storage**: PostgreSQL via Prisma — no new required tables for v1 (confirm re-parses the uploaded file; preview is ephemeral). Optional later: import audit table (out of scope unless needed)

**Testing**: Vitest unit tests for delimiter detection, German Betrag → minor units, DD.MM.YYYY, Wer filter, transfer pairing, preview-has-no-writes; integration tests for preview/confirm authz and household tagging; OpenAPI contract for import routes

**Target Platform**: Responsive web (settings entry + file upload; works on phone)

**Project Type**: Web application (fullstack Next.js at repo root)

**Performance Goals**: Preview/confirm for ≤5k rows completes within a normal authenticated request budget; larger files fail with a clear size/row limit message

**Constraints**: Integer minor units only; no float money; only importer’s Wer rows; no writes on preview (including no account/category create); household tag only for active membership; UTF-8; comma/semicolon auto-detect

**Scale/Scope**: Personal migration import + optional household tag; not bank sync, not multi-user write, not dedupe/idempotency keys in v1

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — session-gated routes; Wer filter + SR-001 (no other-user ledger writes); household membership check for Geteilt; upload not shared across users.
- **II. Mathematical Correctness**: PASS — German amount parser to `bigint` minor units; transfer confirm uses existing balance-neutral `createTransfer`; unit tests with exact cents.
- **III. Expense Data Integrity**: PASS — confirm writes via existing transactional create paths; preview is read-only parse; cancel leaves DB unchanged.
- **IV. Verified Behavior**: PASS — unit tests for parse/pairing; integration for preview no-write + confirm creates; authz denial for non-member householdId.
- **V. Simplicity**: PASS — pure parse module + thin import service wrapping existing create APIs; Complexity Tracking empty.

Post-design re-check: still PASS — see [research.md](./research.md), [data-model.md](./data-model.md), [contracts/openapi.yaml](./contracts/openapi.yaml).

## Project Structure

### Documentation (this feature)

```text
specs/005-csv-import/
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
└── csv-import.ts              # pure: delimiter, headers, Betrag, Datum, pairing, preview plan

src/server/services/
└── import-service.ts          # preview (no writes) + confirm (creates via account/category/tx/transfer)

app/api/v1/imports/
├── preview/route.ts           # POST multipart: file + optional householdId
└── confirm/route.ts           # POST multipart: same file + householdId (re-parse then write)

app/(app)/settings/
└── import/page.tsx            # or panel under settings: upload → preview table → confirm

src/components/
└── CsvImportPanel.tsx         # client UI for two-step flow

src/lib/schemas.ts             # Zod for import options / report DTOs (extend)

tests/unit/csv-import.test.ts
tests/integration/csv-import.test.ts
tests/contract/imports.test.ts
```

**Structure Decision**: Keep parsing pure and unit-tested. Confirm re-uploads/re-parses the same CSV so preview needs no server-side session store. Reuse `createTransfer` for pairs and `createTransaction` for unpaired rows. **US1** confirm only resolves existing accounts/categories (fail if missing); **US2** adds auto-create on confirm. Transfers are never household-tagged. Wer identity = display name or else email.

## Complexity Tracking

> No constitution violations requiring justification.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |
