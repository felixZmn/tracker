# Implementation Plan: Default Categories

**Branch**: `014-default-categories` | **Date**: 2026-08-24 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/014-default-categories/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Provision an **18-category personal starter catalog** (4 income + 14 expense) with **on-demand help text** so new and empty-but-never-provisioned users can categorize immediately. Remember provisioning on the user so clearing/archiving all active categories later does not re-seed. Extend Category with optional `helpText`; expose list/create/update/soft-archive APIs and Categories settings + pickers (info affordance + archive). No new SaaS/hosting category names — Subscriptions and Utilities help intents cover Cursor-like and Hetzner-like spends.

## Technical Context

**Language/Version**: TypeScript 5.x / Node.js 22 LTS (existing app)

**Primary Dependencies**: Next.js 15 App Router, React 19, Tailwind, Auth.js session, Prisma, Zod, Vitest; no new packages

**Storage**: PostgreSQL via Prisma — add nullable `Category.helpText`; add nullable `User.defaultCategoriesProvisionedAt` (provisioning memory). No money fields.

**Testing**: Vitest unit for starter catalog constants (18 names/kinds, every helpText non-empty, FR-003a intents in Subscriptions/Utilities copy); unit for `ensureStarterCategories` decision matrix (seed / flag-only / no-op; count includes archived); integration for new-user seed, create expense with starter (SC-002), concurrent ensure no duplicate actives, existing-with-categories no insert, no re-seed after soft-archive-all, authz isolation, GET/POST/PATCH helpText + archive, layout/UI on-demand help. Existing category/transaction suites stay green.

**Target Platform**: Web application (browser); same deployment as Tracker

**Project Type**: Web application (Next.js full-stack at repo root)

**Performance Goals**: Starter seed is a single transactional batch (≤18 inserts) on first eligible list/ensure; subsequent `listCategories` cost unchanged aside from one nullable timestamp read on the user.

**Constraints**: Categories remain per-user (SR-001/002); sanitize name and helpText at trust boundary; OIDC session unchanged; do not alter split/settle/cashflow math; do not add Software & hosting starter names.

**Scale/Scope**: One catalog module, ensure-on-`listCategories`, category API/DTO/UI for help text + rename + soft-archive, Categories settings + picker info affordance. No household-shared category catalog. No public seed endpoint.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — Seed and mutations only for `requireUser()`’s id; list/update remain user-scoped; helpText sanitized like other free text; no cross-user category leakage.
- **II. Mathematical Correctness**: PASS — No money amounts or aggregations in this feature.
- **III. Expense Data Integrity**: PASS — Categories stay attributable to `userId`; seed is atomic; existing transactions unaffected; helpText optional metadata only.
- **IV. Verified Behavior**: PASS — Automated coverage for seed once, no re-seed, authz, helpText API, and on-demand UI behavior; FR-003a intents asserted via catalog constants/copy tests.
- **V. Simplicity**: PASS — Reuse `Category` rows (not a parallel “template” system); one user timestamp for “already provisioned”; ensure from existing list path rather than a new public seed API.

Post-design re-check: still PASS — see [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md).

## Project Structure

### Documentation (this feature)

```text
specs/014-default-categories/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── categories-api.md
│   └── category-help-ui.md
└── tasks.md
```

### Source Code (repository root)

```text
prisma/schema.prisma
prisma/migrations/…           # helpText + defaultCategoriesProvisionedAt + optional partial unique index

src/server/domain/
└── default-categories.ts     # NEW: 18 name/kind/helpText starters (FR-003a)

src/server/services/
└── category-service.ts       # ensureStarterCategories; create/update/archive with helpText

src/server/api/
└── serialize.ts              # serializeCategory includes helpText

src/lib/
├── api-client.ts             # ApiCategory.helpText
└── schemas.ts                # optional shared Zod for category create/patch

app/api/v1/categories/
├── route.ts                  # GET ensure+list; POST optional helpText
└── [categoryId]/route.ts    # NEW: PATCH name, helpText, and/or soft-archive (owner only)

src/components/
├── CategorySettings.tsx      # create optional helpText; on-demand help; edit help; archive
├── AddTransactionDialog.tsx  # on-demand help in category picker
└── EditTransactionDialog.tsx # on-demand help if separate picker

tests/unit/
├── default-categories.test.ts
├── default-categories-layout.test.ts
└── ensure-starter-categories.test.ts

tests/integration/
└── default-categories.test.ts
```

**Structure Decision**: Single Next.js app. Starter definitions live in domain constants; provisioning runs only inside `listCategories` so settings RSC pages (`settings/categories`, `settings/recurring`, `dashboard`) and `GET /api/v1/categories` (Add/Edit Transaction) all ensure via one path.

## Complexity Tracking

> No constitution violations requiring justification.
