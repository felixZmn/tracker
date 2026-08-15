# Research: Household Members & Configurable Splits

## 1. Roster surface (members + pending invites)

**Decision**: Add `GET /api/v1/households/{householdId}/members` returning `{ items, pendingInvites }` in one round trip. `items` are **active** members with `userId`, `displayName`, `email`, computed `label` (`displayName` else `email` else `"Member"`), and `shareBps` from the current split version (`effectiveTo` null). `pendingInvites` are household-scoped pending, non-expired invites (`id`, `inviteeEmail`, `expiresAt`) — no invite tokens.

**Rationale**: Spec FR-001/FR-002 need a members view that distinguishes pending invitees. There is no GET-by-id household today; DELETE member already exists. One roster DTO avoids a second list-invites round trip and gives Add Transaction / Recurring a labeled member list (today they slice `userId` from split history).

**Alternatives considered**:
- Expand `GET /households` list payloads — leaks other households’ rosters into the list; heavier list.
- Separate `GET .../invites` plus `GET .../members` — extra hop for the primary view.
- Infer roster only from split-ratio history — pending invitees would be missing; former members can still appear in old versions.

## 2. Leave / remove mutation + optional replacement split

**Decision**: Keep `DELETE /households/{householdId}/members/{userId}` as the single leave/remove path (session user deleting self = leave; deleting another = remove). Accept an **optional** JSON body `{ shares?: [{ userId, shareBps }] }`. Perform membership status → `left`, recurring auto-disable (007), and new `SplitRatioVersion` in **one Prisma transaction**.

If `shares` is present: validate remaining members exactly, sum 10000 bps, reject leave/remove on failure (membership unchanged). If omitted: `scaleRemainingShares` (research §4).

**Rationale**: Spec FR-012 requires optional replacement in the same action as exit; a prior `POST /split-ratios` then DELETE is racy (join/leave between calls) and can persist a split that still includes the departing member.

**Alternatives considered**:
- New `POST .../remove` — clearer body semantics, duplicates the existing DELETE.
- Require two requests (save split, then delete) — not atomic; rejected by FR-012.
- DELETE with no body, always scale — contradicts optional explicit split.

## 3. Unsettled-month exit gate (FR-010)

**Decision**: A UTC month **blocks** leave/remove of user U iff:
1. There is no `Settlement` for that household+month with `status=active`, AND
2. There exists at least one non-voided household **expense** in that month where U is the **payer** (`Transaction.userId`) **or** U is listed in that expense’s **effective split** (per-expense override if present, else historized default at `effectiveAt`), including a 0% share.

Do **not** block on household **income**, or on expenses whose effective split does not list U and which U did not pay.

Replace `unsettledMonthsForMember` in `membership-service` with this predicate; return the named UTC `YYYY-MM` list on 409. Month boundaries are the same UTC calendar months as household settlement (`utcMonthRange`).

**Rationale**: Matches clarified Option B. Current implementation only inspects `Transaction.userId` (payer), so a member who only owes a share can leave with open who-owes-whom. Effective split is already computed in settlement/who-owes (`getEffectiveShares` + override parse).

**Alternatives considered**:
- Keep payer-only gate — fails FR-010 as clarified.
- Block all unsettled household months — too strict for months the member never participated in.
- Include income — spec gate is expenses only.

## 4. Proportional scale remainder (CR-004)

**Decision**: Add `scaleRemainingShares(remaining: {userId, shareBps}[]): {userId, shareBps}[]` in `src/server/domain/split.ts` (same module as `allocateByShareBps`):

- Let `R = sum(shareBps)` of remaining members.
- If `R > 0`: `new_i = floor(old_i * 10000 / R)` (integer), then assign leftover `+1` bps in **ascending `userId`** order until the sum is 10000 (same leftover order as expense allocation).
- If `R = 0` (departing member held 100%): fall back to existing `equalShares(remainingIds)` (floor split + leftover by sorted userId). There is no proportion to preserve.

Never use IEEE-754 for the scale. UI must not recompute the scaled result as source of truth.

**Rationale**: Constitution II + spec CR-004 / **FR-012** require one documented integer rule. Reusing the leftover-by-ascending-userId convention keeps one remainder family. The `R=0` equal fallback is specified: it is the only exact way to reach 10000 when remaining prior shares are all zero, and it is **not** a silent reset when a real proportion exists.

**Alternatives considered**:
- Reject leave when `R=0` unless replacement shares supplied — extra UX trap when the 100% payer moves out.
- Largest-remainder / Hare-Niemeyer — different from existing expense remainder; two rules.
- Float percentages then round — forbidden.

## 5. Default split editor (no schema change)

**Decision**: Household default edits use existing `POST /households/{id}/split-ratios` (already any active member, historized). Product UI on the members view reuses `SplitOverrideEditor` with **labels from GET members**, not raw ids. Extend GET split-ratios share objects with optional `label` for history (FR-006). Concurrent valid POSTs: **last successful save wins** — close the previous current version (`effectiveTo = now` of the later save) and insert the new current; no merge of in-flight edits; invalid POSTs leave the current version unchanged. No Prisma model changes: `SplitRatioVersion` / `SplitRatioShare` already store integer `shareBps` totaling 10000.

Invite **token** accept page already has the editor. `PendingInvites` currently POSTs `suggestedShares` unchanged — wire the same editor there so FR-013 holds for in-app accept as well as the token link.

**Rationale**: Backend already supports free splits; the gap is roster + labeled editor + accept-from-list. Spec V: do not add a second split store.

**Alternatives considered**:
- New “current split” table — duplicates historized versions.
- Weights that need not sum to 100% — contradicts FR-004.

## 6. Last member and confirmation

**Decision**: Keep existing “cannot remove the last active member” conflict. No dissolve/archive API. Leave and remove in the UI require an in-product confirm step (not only a browser `confirm()`), naming the person and that they lose household access.

**Rationale**: Clarified Option A; FR-015. Existing service already returns 409 for last member.

## 7. Authorization (unchanged trust model)

**Decision**: Any **active** member of household H may GET the roster, POST split-ratios, DELETE any other member of H, or DELETE self. Non-members, pending invitees, and former members (`status=left`) are deny-closed. After leave, `getHouseholdForMember` continues to 403; personal txs remain. Recurring auto-disable on leave stays in the same transaction (007 FR-014).

**Rationale**: Clarified Option A + existing SR-004. No admin role.

## 8. Testing

**Decision**: Primary proof is Vitest **integration** tests (authz + exact `shareBps` / settlement). Unit tests for `scaleRemainingShares` (including `R=0` and leftover). Contract smoke for new GET members + DELETE body. Playwright smoke on households page if session helpers exist; otherwise integration covers the service and a component-level path is optional polish.

**Rationale**: Constitution IV — exact assertions on money/bps and deny-closed authz, not approximate UI timing.
