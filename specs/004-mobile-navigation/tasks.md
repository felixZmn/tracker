# Tasks: Mobile Navigation

**Input**: Design documents from `/specs/004-mobile-navigation/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Tests**: Playwright viewport checks per plan/quickstart (`tests/e2e/mobile-nav.spec.ts`). Gate behind the same `E2E_OIDC_READY` (or equivalent signed-in) precondition used by existing e2e when full auth is required.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- Single project at repository root: `src/components/`, `tests/e2e/`, `app/(app)/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm branch and navigation contract before UI work

- [ ] T001 Confirm git branch is `004-mobile-navigation` and review [contracts/ui-shell-nav.md](./contracts/ui-shell-nav.md) destinations and `sm` (640px) breakpoint pairing

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared primary-link list and shell entry points both stories use

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [ ] T002 Extract or define a shared primary destinations constant (Dashboard → `/dashboard`, Households → `/households`) usable by horizontal nav and `PrimaryNavMenu` in `src/components/AppShell.tsx` or a tiny `src/components/primary-nav.ts` helper

**Checkpoint**: Foundation ready — user story implementation can begin

---

## Phase 3: User Story 1 - Reach Primary Destinations on a Phone (Priority: P1) 🎯 MVP

**Goal**: Phone-width users can open Dashboard and Households via a separate disclosure; `sm+` keeps the horizontal primary nav.

**Independent Test**: At ~390px width, open the disclosure and navigate to both destinations; at ≥640px, horizontal nav is visible and the phone disclosure is not.

### Tests for User Story 1

- [ ] T003 [P] [US1] Add Playwright coverage in `tests/e2e/mobile-nav.spec.ts` for phone viewport: disclosure visible, horizontal primary nav hidden, Dashboard and Households links work (skip when signed-in e2e auth is unavailable, matching `tests/e2e/auth-dashboard.spec.ts`)
- [ ] T004 [P] [US1] Extend `tests/e2e/mobile-nav.spec.ts` for wide viewport (≥640px): horizontal primary nav visible with both links; phone disclosure not visible

### Implementation for User Story 1

- [ ] T005 [US1] Create `src/components/PrimaryNavMenu.tsx` with toggle + panel listing Dashboard and Households, Escape/outside-click dismiss, `aria-haspopup` / `aria-expanded` / `aria-controls`, accessible name for primary navigation (mirror `src/components/ProfileMenu.tsx` patterns)
- [ ] T006 [US1] Wire `PrimaryNavMenu` into `src/components/AppShell.tsx` with `sm:hidden` (or equivalent) and keep existing horizontal `<nav aria-label="Primary">` as `hidden sm:flex`; ensure profile menu stays account-only
- [ ] T007 [US1] Close the panel on link navigation in `src/components/PrimaryNavMenu.tsx` and verify brand, Add transaction, and Profile remain available on phone widths in `src/components/AppShell.tsx`

**Checkpoint**: US1 MVP — phone users can navigate; wide layout unchanged

---

## Phase 4: User Story 2 - Mobile Nav Matches Existing Visual Language (Priority: P2)

**Goal**: Disclosure panel and toggle match shell visuals; header stays usable without clipping on narrow widths.

**Independent Test**: Visual compare open `PrimaryNavMenu` to `ProfileMenu` (same surface/border/radius/type); no overlapping header controls at 390px.

### Implementation for User Story 2

- [ ] T008 [US2] Align `PrimaryNavMenu` panel/toggle classes with `ProfileMenu` tokens in `src/components/PrimaryNavMenu.tsx` (`rounded-soft`, `border-line`, `bg-surface`, `shadow-soft`, ink/muted hierarchy)
- [ ] T009 [US2] Adjust phone header crowding in `src/components/AppShell.tsx` if needed (spacing/gap; optional `max-sm` shortened Add label with accessible name still conveying “transaction”)

**Checkpoint**: Phone chrome looks consistent with the existing shell

---

## Phase 5: User Story 3 - Keyboard and Assistive Access (Priority: P3)

**Goal**: Keyboard users can open, activate a destination, and dismiss with Escape; SR name is clear.

**Independent Test**: Keyboard-only walkthrough at phone width per SC-004; Escape returns focus to the toggle.

### Tests for User Story 3

- [ ] T010 [P] [US3] Add keyboard assertions in `tests/e2e/mobile-nav.spec.ts` (or document manual steps in quickstart if e2e auth unavailable): open via toggle, Escape closes, focus returns to toggle

### Implementation for User Story 3

- [ ] T011 [US3] Harden focus return and Escape handling in `src/components/PrimaryNavMenu.tsx`; confirm accessible name indicates primary navigation
- [ ] T012 [US3] Optionally coordinate open state in `src/components/AppShell.tsx` so opening ProfileMenu closes PrimaryNavMenu and vice versa (spec edge case)

**Checkpoint**: A11y path meets FR-006 / SC-004

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Validation and status hygiene

- [ ] T013 [P] Run quickstart validation from `specs/004-mobile-navigation/quickstart.md` (`pnpm exec playwright test tests/e2e/mobile-nav.spec.ts` when auth is ready; otherwise manual device-mode smoke)
- [ ] T014 Confirm `src/components/ProfileMenu.tsx` still contains only Settings and Sign out (no Dashboard/Households)
- [ ] T015 Update feature status in `specs/004-mobile-navigation/spec.md` from Draft to Implemented when done

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Start immediately
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS stories
- **US1 (Phase 3)**: Depends on Foundational — MVP
- **US2 (Phase 4)**: Depends on US1 component existing (styling polish)
- **US3 (Phase 5)**: Depends on US1 disclosure; can overlap with US2
- **Polish (Phase 6)**: After desired stories

### User Story Dependencies

- **US1 (P1)**: After Foundational — no dependency on US2/US3
- **US2 (P2)**: After PrimaryNavMenu exists (T005+)
- **US3 (P3)**: After PrimaryNavMenu exists; mutual exclusivity optional

### Within Each User Story

- Prefer writing failing e2e expectations first where auth allows
- Component before AppShell wiring
- Polish after core behavior

### Parallel Opportunities

- T003 and T004 can be authored together in one e2e file
- T008 and T011 touch the same component — prefer sequential
- T013 and T014 can run in parallel after implementation

---

## Parallel Example: User Story 1

```bash
# Tests (same file — sequential edits OK):
Task: "Add Playwright phone viewport coverage in tests/e2e/mobile-nav.spec.ts"
Task: "Extend tests/e2e/mobile-nav.spec.ts for wide viewport"

# Then implement:
Task: "Create src/components/PrimaryNavMenu.tsx"
Task: "Wire PrimaryNavMenu into src/components/AppShell.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1–2
2. Complete Phase 3 (PrimaryNavMenu + AppShell + e2e)
3. **STOP and VALIDATE** at phone and wide widths
4. Demo phone navigation

### Incremental Delivery

1. Setup + Foundational
2. US1 → MVP
3. US2 → visual polish / crowding
4. US3 → a11y hardening + optional menu exclusivity
5. Polish / status

### Parallel Team Strategy

Single-developer feature; one person owns US1 then US2/US3 polish.

---

## Notes

- Do not add Dashboard/Households to ProfileMenu
- Do not introduce a bottom tab bar
- Breakpoint must stay aligned with existing `sm:flex` horizontal nav
- Commit via `/speckit-git-commit` when ready
