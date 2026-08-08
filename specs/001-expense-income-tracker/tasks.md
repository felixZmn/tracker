---
description: "Task list for Expense & Income Tracker implementation"
---

# Tasks: Expense & Income Tracker

**Input**: Design documents from `/specs/001-expense-income-tracker/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Mandatory for authz and monetary calculation (Tracker constitution). Included in stories that touch those areas.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Fullstack Next.js at repo root per plan.md: `app/`, `src/`, `prisma/`, `tests/`

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize the Next.js app, tooling, and local dependencies

- [x] T001 Create Next.js 15 TypeScript App Router project scaffolding at repo root with `app/`, `src/`, `public/` per plan.md
- [x] T002 [P] Add project config files `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `.env.example`
- [x] T003 [P] Configure ESLint and Prettier in `eslint.config.mjs` and `.prettierrc`
- [x] T004 [P] Add Tailwind CSS and Apple-inspired design tokens in `src/styles/globals.css` and `tailwind.config.ts`
- [x] T005 [P] Add Vitest config in `vitest.config.ts` and Playwright config in `playwright.config.ts`
- [x] T006 [P] Create `docker-compose.yml` with PostgreSQL 16 and document optional OIDC test IdP
- [x] T007 Install dependencies (Next.js, React, Auth.js, Prisma, Zod, d3-sankey, Vitest, Playwright) via pnpm and lockfile

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Auth session, database schema, money primitives, and API/authz scaffolding that every story needs

**⚠️ CRITICAL**: No user story work begins until this phase is complete

- [x] T008 Define Prisma schema for User, Account, Category, Transaction, Household, HouseholdMembership, HouseholdInvite, SplitRatioVersion, SplitRatioShare, Settlement, SettlementTransfer in `prisma/schema.prisma`
- [x] T009 Create initial migration and Prisma client helper in `prisma/migrations/` and `src/server/db/prisma.ts`
- [x] T010 [P] Implement integer money helpers (parse/format minor units, no floats) in `src/server/domain/money.ts`
- [x] T011 [P] Implement split share allocation with remainder rule in `src/server/domain/split.ts`
- [x] T012 [P] Implement settlement netting and pairwise obligation algorithm in `src/server/domain/settlement.ts`
- [x] T013 [P] Add shared Zod schemas for MoneyMinor, YearMonth (UTC), CurrencyCode in `src/lib/schemas.ts`
- [x] T014 Configure Auth.js OIDC-only provider (no credentials) in `src/server/auth/auth.ts` and `app/api/auth/[...nextauth]/route.ts`
- [x] T015 Implement session helpers and requireUser/requireHouseholdMember guards in `src/server/auth/session.ts` and `src/server/auth/guards.ts`
- [x] T016 Add Next.js middleware protecting `(app)` routes in `middleware.ts`
- [x] T017 [P] Create API error helper and JSON response utilities (no secret leakage; safe error messages) in `src/server/api/http.ts`
- [x] T018 Implement user upsert-on-login service in `src/server/services/user-service.ts`
- [x] T019 Write failing unit tests for money/split/settlement exactness in `tests/unit/money.test.ts`, `tests/unit/split.test.ts`, `tests/unit/settlement.test.ts`
- [x] T020 Make domain unit tests pass for fixtures in `src/server/domain/*.ts`
- [x] T088 [P] Implement trust-boundary sanitization helpers (strip/escape unsafe HTML in text fields; reject script payloads) in `src/server/api/sanitize.ts`
- [x] T089 [P] Add unit tests for sanitization/XSS rejection on title/description/name fields in `tests/unit/sanitize.test.ts`

**Checkpoint**: DB + OIDC session + money domain + input sanitization ready; user stories can proceed

---

## Phase 3: User Story 1 - Sign In and Land on Dashboard (Priority: P1) 🎯 MVP

**Goal**: OIDC-only sign-in, dashboard as home, sign-out from shell

**Independent Test**: Sign in with OIDC → dashboard for current month; signed-out users cannot see money data

### Tests for User Story 1 (MANDATORY — authz)

- [x] T021 [P] [US1] Add integration test that unauthenticated `/api/v1/me` returns 401 in `tests/integration/authz-me.test.ts`
- [x] T022 [P] [US1] Add Playwright smoke for OIDC mock login landing on dashboard in `tests/e2e/auth-dashboard.spec.ts`

### Implementation for User Story 1

- [x] T023 [P] [US1] Implement `GET /api/v1/me` in `app/api/v1/me/route.ts`
- [x] T024 [P] [US1] Create sign-in page (OIDC only) in `app/(auth)/sign-in/page.tsx`
- [x] T025 [US1] Create authenticated app shell layout with dashboard as default in `app/(app)/layout.tsx` and `app/(app)/page.tsx` (redirect to dashboard)
- [x] T026 [US1] Build dashboard page shell for current month in `app/(app)/dashboard/page.tsx`
- [x] T027 [US1] Add ProfileMenu with sign-out in `src/components/ProfileMenu.tsx`
- [x] T028 [US1] Wire root redirect so opening app while signed in goes to dashboard in `app/page.tsx`

**Checkpoint**: US1 demoable — login, dashboard home, logout

---

## Phase 4: User Story 2 - Add Personal Income and Expense Transactions (Priority: P1)

**Goal**: Globally reachable Add Transaction dialog; persist income/expense with exact minor amounts

**Independent Test**: Open Add Transaction from multiple screens; save income and expense; list shows exact amounts

**Note**: Minimal account/category APIs are included here so transactions are writable before US4 settings UI polish

### Tests for User Story 2 (MANDATORY — money + authz)

- [x] T029 [P] [US2] Add unit/integration tests for create/edit/delete validation and owner-only access (including GET by id denial for other users) in `tests/integration/transactions.test.ts`
- [x] T030 [P] [US2] Add contract test for `POST /transactions` against OpenAPI in `tests/contract/transactions.contract.test.ts`
- [x] T090 [P] [US2] Add contract tests for `PATCH` and `DELETE /transactions/{id}` in `tests/contract/transactions-mutate.contract.test.ts`

### Implementation for User Story 2

- [x] T031 [P] [US2] Implement account service CRUD (create/list; support `isDefault`) in `src/server/services/account-service.ts`
- [x] T032 [P] [US2] Implement category service CRUD (create/list) in `src/server/services/category-service.ts`
- [x] T033 [P] [US2] Add `GET/POST /api/v1/accounts` in `app/api/v1/accounts/route.ts`
- [x] T034 [P] [US2] Add `GET/POST /api/v1/categories` in `app/api/v1/categories/route.ts`
- [x] T035 [US2] Implement transaction create/list/update/delete service with minor-unit amounts and sanitization in `src/server/services/transaction-service.ts`
- [x] T036 [US2] Add `GET/POST /api/v1/transactions` in `app/api/v1/transactions/route.ts`
- [x] T091 [US2] Add `PATCH/DELETE /api/v1/transactions/[transactionId]` in `app/api/v1/transactions/[transactionId]/route.ts`
- [x] T037 [US2] Build AddTransactionDialog (title, description, amount, category, account, income/expense) in `src/components/AddTransactionDialog.tsx`
- [x] T092 [US2] Build edit/delete transaction UI wired to PATCH/DELETE in `src/components/EditTransactionDialog.tsx` and `src/components/TransactionList.tsx`
- [x] T038 [US2] Add global Add Transaction trigger in app shell `src/components/AppShell.tsx` and `app/(app)/layout.tsx`
- [x] T039 [US2] Show personal transaction list on dashboard or dedicated panel in `src/components/TransactionList.tsx`
- [x] T040 [US2] Lock `User.currencyLocked` on first personal transaction in `src/server/services/transaction-service.ts`

**Checkpoint**: Core recording loop works with exact amounts; edit/delete available

**Ordering note (I1):** US2 APIs unblock US3. US4 settings UI can follow US2 (or run after US3) because account/category create APIs already exist in US2; prefer completing US4 before heavy household work so currency/default account UX is ready.

---

## Phase 5: User Story 3 - Monthly Sankey Cashflow Overview (Priority: P2)

**Goal**: Server-computed monthly cashflow rendered as Sankey (incomes → cashflow → expenses + leftover)

**Independent Test**: Fixture incomes/expenses → leftover and node totals match independent integer sum

**Depends on:** US2 (transactions exist). UTC month bucketing.

### Tests for User Story 3 (MANDATORY — money math)

- [x] T041 [P] [US3] Add exact cashflow aggregation tests (UTC month boundaries) in `tests/unit/cashflow.test.ts`
- [x] T042 [P] [US3] Add integration test for `GET /dashboard/cashflow` totals in `tests/integration/cashflow.test.ts`

### Implementation for User Story 3

- [x] T043 [US3] Implement cashflow overview service (UTC yearMonth; income/expense/leftover minor units) in `src/server/services/cashflow-service.ts`
- [x] T044 [US3] Add `GET /api/v1/dashboard/cashflow` in `app/api/v1/dashboard/cashflow/route.ts`
- [x] T045 [US3] Build Sankey visualization client component consuming DTO only in `src/components/CashflowSankey.tsx`
- [x] T046 [US3] Add month switcher on dashboard in `src/components/MonthSwitcher.tsx` and wire into `app/(app)/dashboard/page.tsx`
- [x] T047 [US3] Implement empty-month zero state in `src/components/CashflowSankey.tsx`

**Checkpoint**: Dashboard overview is mathematically trustworthy

---

## Phase 6: User Story 4 - Accounts, Categories, Currency, Profile Settings (Priority: P2)

**Goal**: Settings under profile menu; manage accounts/categories/default account; currency choose-then-lock UX; Apple-inspired polish

**Independent Test**: From profile → settings, set currency (pre-tx), create account/category, set default account; post-tx currency change blocked

**Depends on:** Foundational + US2 APIs (can proceed without US3).

### Tests for User Story 4 (MANDATORY — authz + currency lock)

- [x] T048 [P] [US4] Add integration tests for currency lock (200 then 409) in `tests/integration/currency-lock.test.ts`
- [x] T049 [P] [US4] Add authz test that user B cannot list or GET user A accounts in `tests/integration/account-authz.test.ts`

### Implementation for User Story 4

- [x] T050 [US4] Implement `PUT /api/v1/me/currency` with lock enforcement in `app/api/v1/me/currency/route.ts`
- [x] T093 [US4] Implement set-default-account API (clear other defaults) in `app/api/v1/accounts/[accountId]/default/route.ts`
- [x] T051 [US4] Build settings pages nested under profile navigation in `app/(app)/settings/page.tsx`, `app/(app)/settings/accounts/page.tsx`, `app/(app)/settings/categories/page.tsx`
- [x] T052 [US4] Extend ProfileMenu to link Settings (not primary nav) in `src/components/ProfileMenu.tsx`
- [x] T053 [US4] Build account and category management UI including default-account control in `src/components/AccountSettings.tsx` and `src/components/CategorySettings.tsx`
- [x] T054 [US4] Apply Apple-inspired spacing/typography polish to shell and settings in `src/styles/globals.css` and `src/components/AppShell.tsx`
- [x] T055 [US4] Add first-run setup guidance when no account/category exists in `src/components/SetupBanner.tsx`

**Checkpoint**: Personal setup complete via profile/settings patterns

---

## Phase 7: User Story 5 - Households with Historized Split Ratios (Priority: P3)

**Goal**: Create households, pending invites, accept with 100% split, historized ratio versions, leave blocking

**Independent Test**: Create household → invite → accept → change split → history shows prior ratio; leave blocked when unsettled

### Tests for User Story 5 (MANDATORY — authz + split math)

- [x] T056 [P] [US5] Add unit tests that shareBps must sum to 10000 and effective version lookup in `tests/unit/split-history.test.ts`
- [x] T057 [P] [US5] Add integration tests for invite pending/accept/currency mismatch/non-member household GET denial in `tests/integration/households.test.ts`
- [x] T094 [P] [US5] Add integration test that former member cannot read household after leave while retaining personal txs in `tests/integration/household-former-member.test.ts`

### Implementation for User Story 5

- [x] T058 [US5] Implement household create/list service creating initial 10000 bps creator split in a Prisma `$transaction` in `src/server/services/household-service.ts`
- [x] T059 [US5] Add `GET/POST /api/v1/households` in `app/api/v1/households/route.ts`
- [x] T060 [US5] Implement invite create/accept/decline with currency checks using Prisma `$transaction` on accept (membership + new split version) in `src/server/services/invite-service.ts`
- [x] T061 [US5] Add invite routes in `app/api/v1/households/[householdId]/invites/route.ts`, `app/api/v1/invites/[inviteId]/accept/route.ts`, `app/api/v1/invites/[inviteId]/decline/route.ts`
- [x] T062 [US5] Implement historized split ratio create/list closing prior version in `src/server/services/split-ratio-service.ts`
- [x] T063 [US5] Add `GET/POST /api/v1/households/[householdId]/split-ratios` in `app/api/v1/households/[householdId]/split-ratios/route.ts`
- [x] T064 [US5] Implement member remove/leave with unsettled-month block in `src/server/services/membership-service.ts` and `app/api/v1/households/[householdId]/members/[userId]/route.ts`
- [x] T065 [US5] Build households UI (create, invite, accept, split history; show % mapped from shareBps) in `app/(app)/households/page.tsx` and `src/components/HouseholdPanel.tsx`
- [x] T066 [US5] Show pending invites for current user in `src/components/PendingInvites.tsx`

**Checkpoint**: Households and historized splits work without settlement yet

---

## Phase 8: User Story 6 - Household Transactions & Split Overrides (Priority: P3)

**Goal**: Tag transactions to household; default effective split; optional per-tx override; full amount on payer cashflow

**Independent Test**: Two household expenses (default + override) store correct effective splits for later settlement

### Tests for User Story 6 (MANDATORY — money + authz)

- [x] T067 [P] [US6] Add tests for default vs override effective split resolution in `tests/unit/effective-split.test.ts`
- [x] T068 [P] [US6] Add integration test rejecting household tag on currency mismatch / non-member in `tests/integration/household-transactions.test.ts`

### Implementation for User Story 6

- [x] T069 [US6] Extend transaction service for optional `householdId` + `splitOverride` validation in `src/server/services/transaction-service.ts`
- [x] T070 [US6] Extend existing `POST/PATCH` transaction routes for household fields in `app/api/v1/transactions/route.ts` and `app/api/v1/transactions/[transactionId]/route.ts`
- [x] T071 [US6] Extend AddTransactionDialog with household select and split override editor in `src/components/AddTransactionDialog.tsx` and `src/components/SplitOverrideEditor.tsx`
- [x] T072 [US6] Ensure cashflow includes full payer amount for household-tagged txs in `src/server/services/cashflow-service.ts`

**Checkpoint**: Household spending captured with correct split metadata

---

## Phase 9: User Story 7 - Settle Household Month (Priority: P3)

**Goal**: Settle/re-settle month; pairwise ledger entries; stale on edit/delete; leave rules respect settlement

**Independent Test**: Known fixtures → pairwise obligations and personal settlement txs match hand calculation; re-settle after edit

### Tests for User Story 7 (MANDATORY — money + authz)

- [x] T073 [P] [US7] Add exact settlement fixture tests (nets zero, pairwise amounts, default-account posting) in `tests/unit/settle-month.test.ts`
- [x] T074 [P] [US7] Add integration tests for settle, stale-on-edit, re-settle void/replace, leave blocked, missing-account failure in `tests/integration/settlement.test.ts`
- [x] T075 [P] [US7] Add contract test for `POST /households/{id}/settlements` in `tests/contract/settlements.contract.test.ts`

### Implementation for User Story 7

- [x] T076 [US7] Implement settle/re-settle in a Prisma `$transaction` (UTC month; resolve settlement accounts; void prior; pairwise transfers; personal settlement txs) in `src/server/services/settlement-service.ts`
- [x] T077 [US7] Add `POST /api/v1/households/[householdId]/settlements` and `GET .../settlements/[yearMonth]` in `app/api/v1/households/[householdId]/settlements/route.ts` and `app/api/v1/households/[householdId]/settlements/[yearMonth]/route.ts`
- [x] T078 [US7] Mark settlement stale on household tx edit/delete inside the same Prisma `$transaction` as the mutation in `src/server/services/transaction-service.ts`
- [x] T079 [US7] Build settlement UI (preview who-owes-whom, confirm, stale badge, re-settle) in `src/components/SettlementPanel.tsx` and `app/(app)/households/[householdId]/settle/page.tsx`
- [x] T080 [US7] Surface settlement transactions in `src/components/TransactionList.tsx`

**Checkpoint**: Household fairness loop complete and ledger-visible

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: Hardening, docs validation, UX consistency

- [x] T081 [P] Add OpenAPI-driven contract suite runner for critical paths in `tests/contract/openapi-smoke.test.ts`
- [x] T082 [P] Add Playwright e2e covering add-transaction + cashflow leftover in `tests/e2e/transactions-cashflow.spec.ts`
- [x] T083 [P] Add Playwright e2e for household settle happy path in `tests/e2e/household-settle.spec.ts`
- [x] T084 Review secret/token non-leakage in API errors in `src/server/api/http.ts`
- [x] T095 [P] Add integration test that XSS/script payloads in transaction title are rejected or safely stored/rendered in `tests/integration/xss-input.test.ts`
- [x] T085 Run through `specs/001-expense-income-tracker/quickstart.md` validation scenarios and fix gaps
- [x] T086 [P] Document local run scripts in root `README.md`
- [x] T087 Accessibility pass on dialogs and profile menu (focus trap, labels) in `src/components/AddTransactionDialog.tsx` and `src/components/ProfileMenu.tsx`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies
- **Foundational (Phase 2)**: Depends on Setup — **BLOCKS** all user stories
- **US1 (Phase 3)**: After Foundational — MVP auth shell
- **US2 (Phase 4)**: After Foundational (can follow US1); needs session + schema; includes edit/delete
- **US3 (Phase 5)**: After US2 (needs transactions to aggregate); independent of US4 UI
- **US4 (Phase 6)**: After US2 APIs; can run before or after US3; recommended before US5–US7 (default account + currency UX)
- **US5 (Phase 7)**: After US1 (identity) and preferably US4 currency/default account
- **US6 (Phase 8)**: After US2 + US5
- **US7 (Phase 9)**: After US6 (+ US4 default-account path)
- **Polish (Phase 10)**: After desired stories complete

### User Story Independence

| Story | Independent test focus |
|-------|------------------------|
| US1 | OIDC login → dashboard; unauthenticated denied |
| US2 | Global Add Transaction; exact list amounts |
| US3 | Sankey/DTO leftover equals integer sum |
| US4 | Settings via profile; currency lock |
| US5 | Invite/accept; historized splits; leave block (unsettled) |
| US6 | Household tag + override stored/resolved |
| US7 | Pairwise settle/re-settle exactness |

### Parallel Opportunities

- Phase 1: T002–T006 in parallel after T001
- Phase 2: T010–T013 in parallel; T017 parallel with auth work
- Per story: all `[P]` test tasks in parallel before implementation
- US3 UI (T045) can proceed once T043–T044 exist
- Polish T081–T083, T086 in parallel

---

## Parallel Example: User Story 7

```bash
# Launch tests together:
Task: "Exact settlement fixture tests in tests/unit/settle-month.test.ts"
Task: "Integration settle/stale/re-settle in tests/integration/settlement.test.ts"
Task: "Contract test POST settlements in tests/contract/settlements.contract.test.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 + 2)

1. Phase 1 Setup  
2. Phase 2 Foundational  
3. Phase 3 US1 — sign-in + dashboard shell  
4. Phase 4 US2 — record transactions  
5. **STOP and VALIDATE** per quickstart scenarios 1–2  

### Incremental Delivery

1. US3 Sankey overview  
2. US4 settings/currency polish  
3. US5 households + invites  
4. US6 household transactions  
5. US7 settlement  
6. Polish / e2e  

### Suggested MVP Scope

**US1 + US2** (with foundational money domain + sanitization): authenticated user can record, edit, and delete personal incomes/expenses with exact amounts from a global dialog.

**Remediation note (2026-08-08):** Added T088–T095 for analyze MEDIUM+ fixes (XSS, edit/delete, default account, former-member authz, atomic settle/invite).

---

## Notes

- All money assertions use integer minor units — never floats  
- Authz failures must be tested alongside happy paths for household stories  
- Commit after each task or logical group  
- Checklist format enforced: `- [x] Tnnn [P] [USn] Description with path`
