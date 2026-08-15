---
description: "Task list for Household Members & Configurable Splits"
---

# Tasks: Household Members & Configurable Splits

**Input**: Design documents from `/specs/008-household-members-splits/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Mandatory for authz and monetary calculation (Tracker constitution). Included in stories that touch those areas.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Fullstack Next.js at repo root per plan.md: `app/`, `src/`, `prisma/`, `tests/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Wire 008 contracts and Zod shapes into the existing app (no schema migration)

- [X] T001 [P] Extend contract smoke for 008 paths and share fields (`/households/{householdId}/members`, DELETE body `shares`, labeled split shares) in `tests/contract/openapi-smoke.test.ts` against `specs/008-household-members-splits/contracts/openapi.yaml`
- [X] T002 [P] Add Zod schemas for roster member, pending invite, `MemberExitRequest` (`shares` optional), and optional `label` on split shares in `src/lib/schemas.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared identity labels and integer scale math used by later stories

**⚠️ CRITICAL**: No user story work begins until this phase is complete

- [X] T003 Implement `householdMemberLabel` (`displayName` else `email` else `"Member"`) in `src/server/services/household-service.ts` (or a small helper next to it) so roster, split history, and editors never show opaque ids as the only identity
- [X] T004 [P] Add failing unit tests for `scaleRemainingShares` in `tests/unit/split.test.ts`: proportion 5000/3000/2000 remove last → remaining sum exactly 10000; leftover by ascending `userId`; `R=0` uses equal split among remaining (same leftover rule as `equalShares`)
- [X] T005 Implement `scaleRemainingShares` in `src/server/domain/split.ts` per `specs/008-household-members-splits/research.md` §4 and spec **FR-012**: integer floor `old_i * 10000 / R`, leftover +1 by ascending `userId`; when remaining prior shares total 0 (`R=0`) assign equal shares among remaining
- [X] T006 Make T004 pass against `src/server/domain/split.ts`

**Checkpoint**: Labels and scale math ready; user stories can proceed

---

## Phase 3: User Story 1 - See Who Is in the Household (Priority: P1) 🎯 MVP

**Goal**: Active members can open a household roster with human-readable identities, current default `shareBps` totaling 10000, and pending invites listed separately; non-members denied

**Independent Test**: Two active members + one pending invite; GET/UI shows both members with labels and shares, invitee only under pending; non-member 403; 0% member still listed

### Tests for User Story 1 (MANDATORY — authz + share totals) ⚠️

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation.**
> Money/`shareBps` assertions MUST be exact. Authz tests MUST prove denied cross-user access.

- [X] T007 [P] [US1] Integration tests in `tests/integration/household-members-roster.test.ts`: roster lists active members with labels (not id-only), `shareBps` sum 10000, pending invitee not in `items`, non-member GET 403; after a 10000/0 default, the 0% member remains in `items` with `shareBps=0` (FR-016)

### Implementation for User Story 1

- [X] T008 [US1] Implement `listHouseholdRoster` in `src/server/services/household-service.ts`: active memberships + current split shares (`effectiveTo` null) + pending non-expired invites; `getHouseholdForMember` gate
- [X] T009 [US1] Add `GET` handler in `app/api/v1/households/[householdId]/members/route.ts` returning `{ items, pendingInvites }` per `specs/008-household-members-splits/contracts/openapi.yaml`
- [X] T010 [US1] Render members view in `src/components/HouseholdPanel.tsx` (names/labels, current %, pending invites distinct from members) on `app/(app)/households/page.tsx`
- [X] T011 [US1] Make T007 (and T001 roster path) pass against the GET route and `listHouseholdRoster`

**Checkpoint**: US1 demoable — roster visible and deny-closed

---

## Phase 4: User Story 2 - Set a Free Default Split Among Members (Priority: P1)

**Goal**: Any active member can save a freely chosen default split (e.g. 70/30) that historizes; invalid totals rejected; invitee sets full split on accept (in-app and token); history shows labels

**Independent Test**: Change default 50/50 → 70/30; expense before vs after uses the correct default; expense with override keeps override; history shares have labels; bad total rejected; invitee accept with non-equal shares succeeds

### Tests for User Story 2 (MANDATORY — authz + money) ⚠️

- [X] T012 [US2] Integration tests in `tests/integration/household-members-splits.test.ts`: POST split-ratios 7000/3000; reject total ≠ 10000 or missing member (prior version unchanged); household expenses before/after the change without override allocate via `allocateByShareBps` / who-owes-whom; an expense **with** a per-expense override keeps that override after the default change (CR-003/FR-014); 0% member owes 0; GET split-ratios shares include non-empty `label` (not id-only) for current and prior versions (SC-007/FR-006)
- [X] T013 [US2] Integration tests in `tests/integration/household-members-splits.test.ts` (same file as T012 — do not parallelize): invitee accept with custom shares including all members succeeds; accept omitting invitee or wrong total rejected and invite stays pending

### Implementation for User Story 2

- [X] T014 [US2] Include `label` on each share in `listSplitRatioVersions` / GET `app/api/v1/households/[householdId]/split-ratios/route.ts` using `householdMemberLabel` (join `User`); T012 must fail until labels are present
- [X] T015 [US2] Add default-split editor on the members view in `src/components/HouseholdPanel.tsx` using `src/components/SplitOverrideEditor.tsx` (labels from roster), `POST /api/v1/households/{id}/split-ratios`, and labeled split history
- [X] T016 [US2] Wire `SplitOverrideEditor` into `src/components/PendingInvites.tsx` so in-app accept POSTs the edited `shares` (token page `app/(app)/invites/[token]/page.tsx` already has the editor — keep)
- [X] T017 [US2] Make T012–T013 pass; confirm editor rejects incomplete totals in the UI before save

**Checkpoint**: US2 demoable — free default split + invitee-chosen join split

---

## Phase 5: User Story 3 - Leave the Household (Priority: P1)

**Goal**: A non-last member can leave after confirmation; FR-010 blocks unsettled months where they paid or appear in the effective split (months named); optional replacement shares or proportional scale; last member 409; personal txs remain; recurring auto-disable unchanged (007)

**Independent Test**: Leave when settled → 204, roster/access gone, remaining split sums 10000; unsettled split-only month named 409; last member blocked

### Tests for User Story 3 (MANDATORY — authz + money) ⚠️

- [X] T018 [P] [US3] Integration tests in `tests/integration/household-members-leave.test.ts`: 409 when unsettled expense lists leaver in effective split but they are not payer (UTC `YYYY-MM` named); 409 when they are payer; no block when unsettled expenses neither list them nor are paid by them; leave with no body scales remaining `shareBps` exactly via `scaleRemainingShares`; leave of a 100% member with no body assigns equal shares among remaining (FR-012 `R=0`); leave with valid remaining-only shares uses those; invalid shares 400 and membership unchanged; last member 409; after leave GET roster 403 and personal txs still listed

### Implementation for User Story 3

- [X] T019 [US3] Rewrite `unsettledMonthsForMember` in `src/server/services/membership-service.ts` for FR-010: non-voided household **expenses** only; UTC calendar months (`utcMonthRange` / `YYYY-MM`); block month if no `Settlement status=active` and (payer is target **or** target listed in effective split including 0%)
- [X] T020 [US3] Extend `removeHouseholdMember` in `src/server/services/membership-service.ts`: optional `shares`; validate remaining members + sum 10000 or scale via `scaleRemainingShares`; one Prisma transaction with status `left`, 007 recurring auto-disable, close current split version, create new version (`createdByUserId` = actor)
- [X] T021 [US3] Parse optional JSON body on `DELETE` in `app/api/v1/households/[householdId]/members/[userId]/route.ts`; map validation to 400 and FR-010/last-member to 409 with months in the message
- [X] T022 [US3] Add Leave (self) on `src/components/HouseholdPanel.tsx`: in-product confirmation (FR-015), optional remaining-split editor, call DELETE as session user, show named months on 409
- [X] T023 [US3] Make T018 pass against membership-service and DELETE route

**Checkpoint**: US3 demoable — leave works with scale/explicit split and FR-010 gate

---

## Phase 6: User Story 4 - Remove Someone Else from the Household (Priority: P2)

**Goal**: Any active member can remove another current member using the same DELETE + FR-010 + optional shares rules; UI is Remove (not Leave); non-members denied

**Independent Test**: A removes settled B → B 403 on roster; unsettled split-month 409; last member blocked; non-member cannot remove

### Tests for User Story 4 (MANDATORY — authz + money) ⚠️

- [X] T024 [P] [US4] Integration tests in `tests/integration/household-members-remove.test.ts`: active member A DELETE B succeeds when FR-010 clear; B cannot GET roster; A cannot bypass last-member or FR-010 (UTC `YYYY-MM` named); non-member C DELETE 403; invalid replacement shares 400 leaves B active

### Implementation for User Story 4

- [X] T025 [US4] Add Remove action for other members (not self) on `src/components/HouseholdPanel.tsx` with confirmation naming the person, optional replacement split, same DELETE endpoint as leave
- [X] T026 [US4] Make T024 pass; confirm Leave vs Remove copy so self-exit is not labeled Remove

**Checkpoint**: US4 demoable — any member can remove another under the same gates

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Label consistency, navigation, quickstart proof

- [X] T027 [P] Load member labels from `GET /api/v1/households/{id}/members` in `src/components/AddTransactionDialog.tsx` and `src/components/RecurringSettings.tsx` instead of slicing `userId` from split history
- [X] T028 [P] Add a Members link from `app/(app)/households/[householdId]/dashboard/page.tsx` (and/or `src/components/HouseholdDashboardView.tsx`) to `/households` roster for that household
- [X] T029 Run `specs/008-household-members-splits/quickstart.md` validation (`pnpm test -- tests/unit/split.test.ts tests/integration/household-members-roster.test.ts tests/integration/household-members-splits.test.ts tests/integration/household-members-leave.test.ts tests/integration/household-members-remove.test.ts` and contract smoke)

**Checkpoint**: Feature matches quickstart; labels consistent across household UIs

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS all user stories
- **User Stories (Phase 3+)**: Depend on Foundational
  - US1 (P1) MVP after Phase 2
  - US2 (P1) after Phase 2; uses US1 roster labels in the panel if US1 UI exists, but POST split-ratios + invite accept are independently testable via API
  - US3 (P1) after Phase 2 (`scaleRemainingShares`); UI leave sits on US1 panel
  - US4 (P2) after US3 service/DELETE (same exit path); UI remove sits on US1 panel
- **Polish (Phase 7)**: After desired stories (US1 roster GET at minimum for T027)

### User Story Dependencies

- **User Story 1 (P1)**: After Foundational — no other stories
- **User Story 2 (P1)**: After Foundational — API independently testable; HouseholdPanel editor shares the US1 members view file
- **User Story 3 (P1)**: After Foundational — service independently testable; Leave button on US1 panel
- **User Story 4 (P2)**: After US3 `removeHouseholdMember` / DELETE body — Remove is the other-user UI for the same API

### Within Each User Story

- Tests MUST be written and FAIL before implementation
- Services before routes before UI
- Story complete before next priority when sharing `HouseholdPanel.tsx`

### Parallel Opportunities

- T001 and T002 in parallel
- T004 in parallel with T003
- T012 and T013 share `household-members-splits.test.ts` — sequential, not `[P]`
- T007, T018, T024 `[P]` after Foundational (separate files)
- T027 and T028 in parallel after US1 GET exists

---

## Parallel Example: User Story 1

```bash
# After Phase 2:
Task: "Integration tests for roster GET in tests/integration/household-members-roster.test.ts"

# Then sequential impl:
Task: "listHouseholdRoster in src/server/services/household-service.ts"
Task: "GET app/api/v1/households/[householdId]/members/route.ts"
Task: "Roster UI in src/components/HouseholdPanel.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Roster GET + HouseholdPanel independently
5. Demo who is in the household

### Incremental Delivery

1. Setup + Foundational → labels + scale math
2. US1 → roster MVP
3. US2 → free default split + invitee accept editor
4. US3 → leave + FR-010 + scale/explicit
5. US4 → remove other member
6. Polish → labeled pickers + dashboard link + quickstart

### Parallel Team Strategy

1. Together: Phase 1–2
2. Then: A = US1 UI/API, B = US2 split tests/history labels (avoid both editing `HouseholdPanel.tsx` at once), C = US3 membership-service (no panel until US1 lands)
3. US4 after US3 API

---

## Notes

- [P] tasks = different files, no dependencies
- No Prisma migration in this feature (existing `HouseholdMembership` / `SplitRatioVersion`)
- `shareBps` totals **10000**; never float
- FR-010 is **expenses** only (not household income)
- Recurring auto-disable on leave already in `membership-service` (007) — keep inside the same transaction in T020
- Commit after each task or logical group
- Verify tests fail before implementing
