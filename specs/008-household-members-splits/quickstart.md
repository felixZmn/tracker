# Quickstart: Household Members & Configurable Splits

Validation guide for feature 008. Implementation details live in tasks/impl; this proves roster, free default splits, and leave/remove end-to-end.

## Prerequisites

- App runnable with `DATABASE_URL` and OIDC test users (same as existing integration suite).
- Spec/contracts: [spec.md](./spec.md), [data-model.md](./data-model.md), [contracts/openapi.yaml](./contracts/openapi.yaml).

## Setup

```bash
# from repo root
pnpm install
pnpm exec prisma migrate deploy
pnpm test -- tests/unit/split.test.ts \
  tests/integration/household-members-roster.test.ts \
  tests/integration/household-members-splits.test.ts \
  tests/integration/household-members-leave.test.ts \
  tests/integration/household-members-remove.test.ts
```

(Filenames match `tasks.md` story test files.)

## Scenarios

### 1. Roster (happy path)

1. Users **A** and **B** active in household **H**; pending invite to **C**.
2. As A, `GET /api/v1/households/{H}/members`.
3. Expect `items` length 2 with recognizable `label` (not a raw id-only string) and `shareBps` summing to 10000; **C** only in `pendingInvites`.
4. As non-member **D**, same GET → **403**.

### 2. Free default split

1. As A, `POST /api/v1/households/{H}/split-ratios` with shares A=7000, B=3000.
2. Expect **201**; current version matches 70/30.
3. POST with total ≠ 10000 or missing B → **400**; current version unchanged.
4. Create a household expense **before** and **after** the change (no override). Who-owes-whom / settlement uses the prior default for the earlier expense and 70/30 for the later. Exact minor-unit match to independent `allocateByShareBps`.
5. Create a household expense with a **per-expense override**, then change the default to 70/30: that expense’s owed amounts still follow the override.
6. GET split-ratios: each share has a recognizable `label` (not id-only). GET members after a 10000/0 split still lists the 0% member.

### 3. Invitee sets split on accept (FR-013)

1. Invite C; as C, accept with **non-equal** shares that include A, B, C and sum to 10000.
2. Expect C active; current split equals what C posted.
3. Accept with omitted C or total ≠ 10000 → **400**; invite still pending.

In-app pending list and token-link accept must both send the edited `shares` (not silently `suggestedShares` only).

### 4. Leave / remove gate (FR-010)

1. Month M: A pays a household expense whose effective split **includes B**; M is unsettled.
2. `DELETE .../members/{B}` → **409**; message names UTC `M` (`YYYY-MM`).
3. Settle M, then DELETE B with no body → **204**; B cannot GET roster (**403**); remaining current split sums to 10000.
4. Repeat with B as **payer** of an unsettled expense (A may have 0%): still **409** until settled.
5. Unsettled month whose expenses neither list B in the split nor have B as payer → does **not** block B.

### 5. Optional replacement vs scale

1. Current 7000/3000 A/B; A removes B with **no** body → remaining A has 10000 (scale).
2. Three members 5000/3000/2000; remove the 2000 member with no body → remaining shares scale to 10000 with integer leftover by ascending userId (`scaleRemainingShares`).
3. Three members 10000/0/0; remove the 10000 member with no body → remaining two get equal 5000/5000 (FR-012 when remaining prior shares total 0).
4. Remove with invalid `shares` (still includes departing user, or total ≠ 10000) → **400**; membership unchanged.
5. Remove with valid remaining-only shares → those shares become current.

### 6. Last member

1. Household with only A. `DELETE .../members/{A}` → **409** (not 204).

### 7. UI smoke (if e2e session available)

1. Open Households → members view for H: names + current % visible in under 30s.
2. Edit default split to 70/30, save, reload: 70/30 shown.
3. Leave/remove shows a confirmation before the request.
