---
description: "Task list for Household Navigation"
---

# Tasks: Household Navigation

**Input**: Design documents from `/specs/012-household-nav/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Mandatory for authz (Tracker constitution). Last-used is a per-user preference (SR-001–SR-003). No new money math; existing split/settle suites stay green (SC-006).

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Fullstack Next.js at repo root per plan.md: `app/`, `src/`, `prisma/`, `tests/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Contract/layout smoke so nav labels and paths stay aligned with 004

- [x] T001 [P] Add source/contract smoke in `tests/unit/household-nav-layout.test.ts` that `src/components/primary-nav.ts` keeps Households `href` `/households` (and Dashboard `/dashboard`), and that `specs/012-household-nav/contracts/household-nav-ui.md` names `/households`, `/households/{householdId}/dashboard`, and `/households/{householdId}/settings`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Pure primary-household resolve, last-used column, and touch/create writes used by every story

**⚠️ CRITICAL**: No user story work begins until this phase is complete

- [x] T002 [P] Add failing unit tests in `tests/unit/household-nav.test.ts` for `resolvePrimaryHousehold`: last-used id wins when it is in the membership set; stale last-used is ignored; fallback is lexicographic min remaining id (stable); empty memberships → `null`; last-used `null` with two ids → min id
- [x] T003 Implement `resolvePrimaryHousehold` in `src/lib/household-nav.ts` per `specs/012-household-nav/data-model.md`
- [x] T004 Make T002 pass against `src/lib/household-nav.ts` in `tests/unit/household-nav.test.ts`
- [x] T005 Add nullable `User.lastUsedHouseholdId` FK to `Household` with `onDelete: SetNull` in `prisma/schema.prisma` and generate a Prisma migration
- [x] T006 Implement `touchLastUsedHousehold(userId, householdId)` in `src/server/services/household-service.ts` (set only after an **active** membership check; no-op if not a member). On success, `createHousehold` in the same file MUST set `lastUsedHouseholdId` to the new household
- [x] T007 Integration tests in `tests/integration/household-nav.test.ts`: `createHousehold` stores last-used; `touchLastUsedHousehold` updates it for a member and ignores a household the user does not belong to; after leave, `resolvePrimaryHousehold` with the stale id falls back (FR-002, SR-001, SR-002). Do not mark [P] — later stories append to this file. Do not assert post-leave `router.push` here (that is T020 / FR-015).

**Checkpoint**: Resolve + last-used persistence ready; user stories can proceed

---

## Phase 3: User Story 1 - Households Opens the Primary Household Dashboard (Priority: P1) 🎯 MVP

**Goal**: Choosing Households opens the primary household dashboard (or empty state). Last-used is written on dashboard and settle views. Management is not the landing: a settings page exists so Members is not a dead hash on the old list.

**Independent Test**: Member of one household chooses Households → that household’s dashboard. User with no households → empty state with create (and incoming invites). Non-member dashboard URL fails closed. Personal Dashboard nav unchanged.

### Tests for User Story 1 (MANDATORY — authz) ⚠️

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation.**
> Authz tests MUST prove denied cross-user access.

- [x] T008 [P] [US1] Extend `tests/unit/household-nav-layout.test.ts`: `app/(app)/households/page.tsx` uses `resolvePrimaryHousehold` / `redirect` (or empty state, not `HouseholdPanel` as the only landing); `app/(app)/households/[householdId]/dashboard/page.tsx` Members (or settings) href is `/households/{id}/settings` not `#household-`; `src/components/primary-nav.ts` Households href remains `/households`
- [x] T009 [US1] Extend `tests/integration/household-nav.test.ts`: user with one membership — resolved primary is that household; user with none — resolve is `null`; non-member `getHouseholdForMember` for another user’s household is denied (SR-001, SR-003)

### Implementation for User Story 1

- [x] T010 [US1] Rewrite `app/(app)/households/page.tsx` as the resolver: `requireUser`, load active memberships + `lastUsedHouseholdId`, `resolvePrimaryHousehold`, `redirect` to `/households/{id}/dashboard` (forward `?month=` when valid) or render empty state (create household form + `PendingInvites` from `src/components/PendingInvites.tsx`). Do not render the full multi-household `HouseholdPanel` list as the landing
- [x] T011 [P] [US1] Update `app/(app)/households/[householdId]/dashboard/page.tsx`: after membership check call `touchLastUsedHousehold`; replace Members `#household-` link with `/households/{householdId}/settings`; keep Settle `?month=` and `HouseholdDashboardView`
- [x] T012 [P] [US1] Add `app/(app)/households/[householdId]/settings/page.tsx`: `requireUser`, membership `notFound` (same pattern as dashboard), call `touchLastUsedHousehold`, render existing `src/components/HouseholdPanel.tsx` so management is not lost (US3 will scope the panel to this household)
- [x] T013 [P] [US1] Call `touchLastUsedHousehold` from `app/(app)/households/[householdId]/settle/page.tsx` after the membership gate (FR-014)
- [x] T014 [US1] Make T008 and T009 pass against `app/(app)/households/page.tsx`, `app/(app)/households/[householdId]/dashboard/page.tsx`, and `app/(app)/households/[householdId]/settings/page.tsx`

**Checkpoint**: Households nav lands on a dashboard or empty state. Settings URL exists. Switcher and single-household settings polish are later stories.

---

## Phase 4: User Story 2 - Subtle Switch When There Is More Than One Household (Priority: P1)

**Goal**: Dashboard shows a compact switcher only when the user has more than one household (current household included, marked selected); choosing one opens that dashboard (keeping `?month=` when set) and last-used follows because the destination page touches it.

**Independent Test**: Two households A and B — switcher on A’s dashboard, pick B, see B’s dashboard; Households later opens B. One household — no switcher.

### Tests for User Story 2

- [x] T015 [P] [US2] Extend `tests/unit/household-nav-layout.test.ts`: `app/(app)/households/[householdId]/dashboard/page.tsx` imports `HouseholdSwitcher`; `src/components/HouseholdSwitcher.tsx` renders nothing useful when `households.length <= 1` (no switcher UI) and lists names when length > 1, **including the current household**
- [x] T016 [US2] Extend `tests/integration/household-nav.test.ts`: user in A then B — after `touchLastUsedHousehold` for B, `resolvePrimaryHousehold` returns B; switcher list helper / `listHouseholdsForUser` includes only active memberships

### Implementation for User Story 2

- [x] T017 [P] [US2] Add `src/components/HouseholdSwitcher.tsx`: props `households: { id: string; name: string }[]`, `currentId`, optional `yearMonth`; if length ≤ 1 return null; otherwise a compact control secondary to the dashboard (select or equivalent, not a full-width second dashboard) listing **all** given households including `currentId` (marked selected); native overflow/scroll so many names stay choosable; navigating to `/households/{id}/dashboard` with `?month=` when `yearMonth` is set. Opening the list without navigating MUST NOT call last-used APIs
- [x] T018 [US2] Load `listHouseholdsForUser` in `app/(app)/households/[householdId]/dashboard/page.tsx` and render `HouseholdSwitcher` (names only; current household included in the list). Preserve `yearMonth` on switch
- [x] T019 [US2] Make T015 and T016 pass against `src/components/HouseholdSwitcher.tsx` and `app/(app)/households/[householdId]/dashboard/page.tsx`

**Checkpoint**: Multi-household switch works; last-used follows dashboard visits.

---

## Phase 5: User Story 3 - Dedicated Household Settings (Priority: P1)

**Goal**: Settings is **this** household’s management (members, default split, outgoing invites, leave, remove) plus create household. Dashboard is not a members/split dump. After create, go to the new household’s dashboard. After **leave** (self-exit), go to `/households` (resolver). After **remove** of another member, stay on settings.

**Independent Test**: From a household dashboard open settings; members/split for **that** household only. Create from settings (or empty state) → land on the new dashboard. Leave this household → Households landing (other dashboard or empty), not dead settings. Remove another member → still on this household’s settings.

### Tests for User Story 3 (MANDATORY — authz) ⚠️

- [x] T020 [P] [US3] Extend `tests/unit/household-nav-layout.test.ts`: `app/(app)/households/[householdId]/settings/page.tsx` imports `HouseholdPanel` and does **not** import `PendingInvites`; `app/(app)/households/[householdId]/dashboard/page.tsx` does **not** import `HouseholdPanel`; after-create navigation in `src/components/HouseholdPanel.tsx` targets `/households/` + `/dashboard`; after **leave** (self-exit) navigation targets `/households` (not personal `/dashboard`, not remaining on `/settings`); after **remove** of another member the source MUST NOT `router.push("/households")` (stay on settings) (FR-015, SC-007, SC-008)
- [x] T021 [US3] Extend `tests/integration/household-nav.test.ts`: non-member denied settings the same way as dashboard (`getHouseholdForMember`) (SR-001, SR-003). Do **not** re-assert `createHousehold` last-used or stale-id fallback (those are T007 / FR-002). After the actor **leaves**, `getHouseholdForMember` for that household is denied for them (membership gone).

### Implementation for User Story 3

- [x] T022 [US3] Refactor `src/components/HouseholdPanel.tsx` to take `householdId` (and optional empty-state-only create): show members, default split, **outgoing** invites, leave, and remove for **that** household only; keep create form; on successful create `router.push` `/households/{newId}/dashboard` (service already sets last-used in T006); on successful **leave** (session user exiting) `router.push("/households")` so the resolver opens a remaining dashboard or the empty state (FR-015, SC-007); on successful **remove** of another member stay on this settings view (SC-008). Remove the “Your households” multi-card list and dashboard/settle links that duplicated the old landing
- [x] T023 [US3] Pass `householdId` from `app/(app)/households/[householdId]/settings/page.tsx` into `HouseholdPanel`. Empty-state create on `app/(app)/households/page.tsx` MUST still create then land on the new dashboard (same push/redirect as settings)
- [x] T024 [US3] Make T020 and T021 pass against `src/components/HouseholdPanel.tsx`, `app/(app)/households/[householdId]/settings/page.tsx`, and `app/(app)/households/page.tsx`

**Checkpoint**: Settings is per-household; create lands on the new dashboard; leave lands on the Households resolver; remove-other stays on settings.

---

## Phase 6: User Story 4 - Invites Still Reachable After the List Page Goes Away (Priority: P2)

**Goal**: Incoming invites on empty state (already US1) **and** as a compact notice on the household dashboard. Settings keep outgoing only. Accept → that household’s dashboard; last-used set in the accept service.

**Independent Test**: Pending incoming + no memberships → empty state accept → that dashboard. Pending incoming + existing membership → notice on dashboard, not on settings; accept → new household dashboard.

### Tests for User Story 4 (MANDATORY — authz) ⚠️

- [x] T025 [P] [US4] Extend `tests/unit/household-nav-layout.test.ts`: `app/(app)/households/[householdId]/dashboard/page.tsx` imports `PendingInvites`; `app/(app)/households/[householdId]/settings/page.tsx` does not; `app/(app)/invites/[token]/page.tsx` after accept navigates to `/households/` and `/dashboard` (not only `/households`)
- [x] T026 [US4] Extend `tests/integration/household-nav.test.ts`: `acceptInvite` (and token accept if covered) sets `lastUsedHouseholdId` to the joined household; non-invitee still cannot accept (existing invite authz remains)

### Implementation for User Story 4

- [x] T027 [P] [US4] Mount `src/components/PendingInvites.tsx` on `app/(app)/households/[householdId]/dashboard/page.tsx` as a compact notice (not a second dashboard). After accept, navigate to `/households/{householdId}/dashboard` (from `src/components/PendingInvites.tsx` using the invite’s `householdId`)
- [x] T028 [P] [US4] Set last-used in `src/server/services/invite-service.ts` `acceptInvite` and `acceptInviteByToken` on success. Update `app/(app)/invites/[token]/page.tsx` to `router.push` `/households/{id}/dashboard` after accept (FR-009)
- [x] T029 [US4] Make T025 and T026 pass against `src/components/PendingInvites.tsx`, `app/(app)/households/[householdId]/dashboard/page.tsx`, `src/server/services/invite-service.ts`, and `app/(app)/invites/[token]/page.tsx`

**Checkpoint**: Incoming invites survive the list-page removal; accept opens the new dashboard.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Leftover links, e2e, quickstart, existing money suites

- [x] T030 [P] Update remaining `#household-` / “Back to households” links that should stay on the resolver or dashboard: `app/(app)/invites/[token]/page.tsx` error link may stay `/households`; grep `app/` and `src/components/` for `#household-` and old list assumptions
- [x] T031 [P] Adjust `tests/e2e/mobile-nav.spec.ts` if needed so Households still matches `/households` (dashboard redirect URLs already match `/\/households/`)
- [x] T032 Run `specs/012-household-nav/quickstart.md` automated commands (`tests/unit/household-nav.test.ts`, `tests/unit/household-nav-layout.test.ts`, `tests/integration/household-nav.test.ts`, plus `tests/integration/household-members-splits.test.ts` and `tests/integration/settlement.test.ts` for SC-006) and complete the manual UI smoke items (SC-003, SC-004, leave vs remove)
- [x] T033 Mark completed tasks `[X]` in `specs/012-household-nav/tasks.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS all user stories
- **User Story 1 (P1)**: After Foundational — MVP landing
- **User Story 2 (P1)**: After US1 (switcher lives on the dashboard page)
- **User Story 3 (P1)**: After US1 (settings page exists); can overlap US2 (different files: `HouseholdPanel.tsx` vs `HouseholdSwitcher.tsx`)
- **User Story 4 (P2)**: After US1 (dashboard + empty state); settings “no PendingInvites” is enforced in US3 layout tests
- **Polish**: After desired stories

### User Story Dependencies

- **User Story 1**: After Foundational only
- **User Story 2**: After US1 (needs dashboard page)
- **User Story 3**: After US1 (needs settings page stub); independent of US2 if staffed separately
- **User Story 4**: After US1; after US3 to keep incoming invites off settings (or do US4 dashboard mount first and US3 already forbids `PendingInvites` on settings)

### Parallel Opportunities

- T001 with T002
- T008, T011, T012, T013 after T010 starts (T011–T013 different files)
- T015 // T017; T020 // T022 after US1
- T025 // T027 // T028
- T030 // T031

---

## Parallel Example: User Story 1

```bash
# After T010 (resolver page):
Task: "Dashboard Members → settings + touchLastUsed in app/(app)/households/[householdId]/dashboard/page.tsx"
Task: "Settings page stub in app/(app)/households/[householdId]/settings/page.tsx"
Task: "Settle touchLastUsed in app/(app)/households/[householdId]/settle/page.tsx"
```

---

## Parallel Example: User Story 4

```bash
Task: "PendingInvites on dashboard + accept navigation in src/components/PendingInvites.tsx"
Task: "acceptInvite last-used + token page dashboard push in src/server/services/invite-service.ts and app/(app)/invites/[token]/page.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 Setup
2. Phase 2 Foundational (schema + resolve + touch)
3. Phase 3 US1 (resolver, empty state, dashboard landing, settings stub)
4. **STOP and VALIDATE** Households opens a dashboard
5. Do not ship as the only story if members still need the old list — settings stub must mount `HouseholdPanel`

### Incremental Delivery

1. Setup + Foundational
2. US1 → dashboard landing
3. US2 → switcher
4. US3 → per-household settings + create → new dashboard; leave → resolver; remove-other → stay
5. US4 → incoming invite notice + accept landing
6. Polish + quickstart + split/settle still green

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to spec user stories US1–US4
- Verify tests fail before implementing
- `PRIMARY_NAV_ITEMS` Households href stays `/households` (resolver)
- Do not change split or settlement math
- Commit after each task or logical group
