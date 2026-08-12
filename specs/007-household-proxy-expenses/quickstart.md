# Quickstart: Household Proxy Expenses

Validation guide for feature 007. Implementation details live in tasks/impl; this proves the share model end-to-end.

## Prerequisites

- App runnable with `DATABASE_URL` and OIDC test users (same as existing integration suite).
- Two users **A** and **B** who are **active** members of the same household **H** (matching currency).
- Each has at least one usable account and one expense category.
- Spec/contracts: [spec.md](./spec.md), [data-model.md](./data-model.md), [contracts/openapi.yaml](./contracts/openapi.yaml).

## Setup

```bash
# from repo root
npm ci
npx prisma migrate deploy
npm test -- tests/integration/household-proxy-expenses.test.ts
```

(Adjust test path if tasks rename the file.)

## Scenarios

### 1. Proxy create (happy path)

1. As **A**, `POST /api/v1/transactions` with `type=expense`, `householdId=H`, `ownerUserId=B`, B’s `accountId` / `categoryId`, known `amountMinor`.
2. Expect **201**; body `userId=B`, `createdByUserId=A`, `createdViaProxy=true`.
3. As **B**, list transactions / account balance: expense present; balance decreased by exact `amountMinor`.
4. As **A**, personal expense totals for that month **exclude** this row as A’s spend.

### 2. Proxy create denials

| Attempt | Expect |
|---------|--------|
| A creates for B **without** `householdId` | 400/403 |
| A creates `type=income` for B | 400/403 |
| A uses A’s `accountId` with `ownerUserId=B` | 400/403 |
| Non-member C creates for B with H | 403 |

### 3. Shared-list mutate

1. Seed household-tagged expense owned by B (self-entered).
2. As A, PATCH amount → **200**; `updatedByUserId=A`; B’s balance matches new amount.
3. Seed B’s **personal untagged** self-entered expense.
4. As A, PATCH/DELETE → **403**.
5. Seed proxy-created expense for B; as A, untag `householdId` via UI → warning shown (FR-016); after untag, as A void → **200** (proxy provenance).

### 4. Settlement payer

1. Proxy household expense for B amount T.
2. Compute who-owes-whom / settle for month.
3. **B** is payer of T; **A** is not treated as payer solely for recording.

### 5. Recurring for other member

1. As A, `POST /api/v1/recurring` with `householdId=H`, `kind=expense`, `ownerUserId=B`, B’s account/category.
2. Run due generation → exactly one expense with `userId=B`, `createdViaProxy` consistent with attribution rules.
3. Rerun → no duplicate for same `yearMonth`.

### 6. Leave auto-disable

1. Active household recurring expense designated for B.
2. B leaves H (membership → left).
3. Definition `active=false`; further generation creates nothing; A cannot proxy-create for B on H.

### 7. Attribution UI (manual or Playwright)

1. Open proxy-created expense as B or A.
2. UI shows owner B and recorded-by A (no false proxy when B self-enters).

## Expected outcomes checklist

- [ ] SC-001 proxy create ownership + deny untagged
- [ ] SC-002 shared-list mutate boundaries
- [ ] SC-003 recurring generation for other member idempotent
- [ ] SC-004 settlement payer = designated owner
- [ ] SC-005 attribution visible
- [ ] SC-006 leave denies proxy + auto-disables recurring
- [ ] SC-007 exact minor-unit balances
- [ ] SC-008 untag warning shown in UI

## Notes

- Co-member account/category lookup: `GET /households/{H}/members/{B}/accounts` and `.../categories` (see contract).
- Non-owner GET-by-id uses the same shared-list mutate gate as PATCH/DELETE (no personal ledger list).
- No notification assertions (FR-015).
