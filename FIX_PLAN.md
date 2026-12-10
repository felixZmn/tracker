# Fix Plan — `tracker`

Companion to `SECURITY_REVIEW.md` (finding IDs match). Code blocks are **sketches** written against the repo's current helper names (`ServiceError`, `assertActiveCoMembers`, `getHouseholdForMember`, `createTestUser`, …); none were compiled or run (no Node/Postgres in the review sandbox). Every fix lands with its failing-first test.

**Principles (aligned to the Constitution):** (1) authorize *every* identifier, not just the caller; (2) push invariants into Postgres so a missed check fails closed; (3) financial history is append-only/auditable; (4) CI must run the authz suite against a real DB.


## F-01 — Unvalidated `splitOverride[].userId` (P0)

**Root cause.** Authorization is applied to the *caller* only. The override list is persisted as JSON, later consumed by `settleHouseholdMonth` / `getWhoOwesWhom`, which treat every id inside as a legitimate tenant: they write rows into that user's ledger and resolve their name/e-mail. No DB constraint can reject it (JSON, no FK).

**Containment (hotfix, deployable alone).**
1. Reject at write time (below).
2. In `settleHouseholdMonth` and `getWhoOwesWhom`, **fail closed** if any referenced user is not a member (any status) of the household — protects against rows already in the DB.
3. Remove `inviteeUserId` from `serializeInvite` (the id-harvest vector).
4. Run retro queries (SECURITY_REVIEW §6.2) and quarantine hits (see data remediation).

**Permanent fix — application layer (new shared validator used by transaction create/update *and* recurring create/patch):**
```ts
// src/server/services/split-override.ts  (new)
import type { Prisma } from "@/src/generated/prisma/client";
import { ServiceError } from "@/src/server/api/service-error";
import { assertSharesSumToTotal } from "@/src/server/domain/split";
import { prisma } from "@/src/server/db/prisma";

export type OverrideShare = { userId: string; shareBps: number };

export async function assertSplitOverrideValid(
  householdId: string,
  shares: OverrideShare[],
  db: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<void> {
  if (shares.length === 0 || shares.length > 50) {
    throw new ServiceError("validation_error", "splitOverride must contain 1–50 shares");
  }
  const ids = shares.map((s) => s.userId);
  if (new Set(ids).size !== ids.length) {
    throw new ServiceError("validation_error", "splitOverride contains duplicate users");
  }
  try {
    assertSharesSumToTotal(shares); // sum = 10000, integer, non-negative
  } catch (e) {
    throw new ServiceError("validation_error", e instanceof Error ? e.message : "Invalid split override");
  }
  const active = await db.householdMembership.findMany({
    where: { householdId, status: "active", userId: { in: ids } },
    select: { userId: true },
  });
  if (active.length !== ids.length) {
    // generic message: do not reveal which id exists
    throw new ServiceError("validation_error", "splitOverride must only name active household members");
  }
}
```
Call sites (replace the existing `assertSharesSumToTotal` / `assertShareBpsTotal` blocks):
```diff
--- a/src/server/services/transaction-service.ts
@@ createTransaction  (≈ :269)
-      if (input.splitOverride?.length) {
-        try { assertSharesSumToTotal(input.splitOverride); } catch (e) { throw new ServiceError(...) }
-        splitOverride = input.splitOverride;
+      if (input.splitOverride?.length) {
+        await assertSplitOverrideValid(input.householdId, input.splitOverride, db);
+        splitOverride = input.splitOverride;
@@ updateTransaction (≈ :504-516)  — use the tx's resulting householdId, not the input's
+        await assertSplitOverrideValid(nextHouseholdId, input.splitOverride, db);
--- a/src/server/services/recurring-service.ts
@@ create (≈ :141-145) and patch
-    assertShareBpsTotal(input.splitOverride);
+    await assertSplitOverrideValid(householdId, input.splitOverride, db);
```
`assertShareBpsTotal` in `household-service.ts:197` should also gain the non-negative/integer check (it is sum-only today).

Settlement/who-owes **read-time guard** (defense in depth, protects existing rows):
```ts
// settlement-service.ts, before $transaction  (≈ :99)
const members = await prisma.householdMembership.findMany({
  where: { householdId }, select: { userId: true },       // any status: former members legitimately appear in old months
});
const allowed = new Set(members.map((m) => m.userId));
for (const id of affectedUserIds) {
  if (!allowed.has(id)) {
    throw new ServiceError("validation_error", "Household data references a non-member; contact support");
  }
}
```
Also: never echo ids in errors (`resolveSettlementAccount` message at `:28-31` → generic text), and build `memberLabels` only from `allowed`.

**Permanent fix — database layer (the backstop that makes the bug class impossible):** normalize overrides into a table and let Postgres enforce membership.
```prisma
model TransactionSplitShare {
  transactionId String
  householdId   String
  userId        String
  shareBps      Int
  transaction Transaction         @relation(fields: [transactionId], references: [id], onDelete: Cascade)
  membership  HouseholdMembership @relation(fields: [householdId, userId], references: [householdId, userId], onDelete: Restrict)
  @@id([transactionId, userId])
}
// HouseholdMembership already has @@unique([householdId, userId]) (schema.prisma:198) — usable as the FK target.
```
```sql
ALTER TABLE "TransactionSplitShare" ADD CONSTRAINT bps_range CHECK ("shareBps" BETWEEN 0 AND 10000);
```
Migration plan: expand → dual-write (service writes both JSON and rows) → backfill → switch reads → drop JSON column. Same for `RecurringDefinitionSplitShare`. Add a **deferrable constraint trigger** (or service-level assertion in the same DB transaction) for "sum = 10000" since CHECK cannot aggregate.

Add composite ownership FKs for account/category references (kills the "account of another user" class too):
```prisma
model Account  { /* … */ @@unique([id, userId]) }
model Category { /* … */ @@unique([id, userId]) }
model Transaction {
  account  Account   @relation(fields: [accountId, userId], references: [id, userId], onDelete: Restrict)
  category Category? @relation(fields: [categoryId, userId], references: [id, userId], onDelete: Restrict)
  // transferToAccount: same pattern with [transferToAccountId, userId]
}
```
```sql
-- zero-downtime: add NOT VALID, fix violations, then VALIDATE
ALTER TABLE "Transaction" ADD CONSTRAINT tx_account_owner FOREIGN KEY ("accountId","userId")
  REFERENCES "Account"("id","userId") NOT VALID;
SELECT count(*) FROM "Transaction" t JOIN "Account" a ON a.id=t."accountId" WHERE a."userId"<>t."userId";  -- expect 0
ALTER TABLE "Transaction" VALIDATE CONSTRAINT tx_account_owner;
```
(`categoryId` nullable → MATCH SIMPLE skips null; `userId` is never null.) Same for `RecurringDefinition`. Note: Prisma generates composite FKs natively from the schema above — verify the generated SQL in the migration diff.

**Data remediation (review-only; do not auto-run).**
1. Export hits of retro queries 1–3 to a ticket.
2. For forged settlements: set `Transaction.voidedAt = now()` on `type='settlement'` rows whose `userId` is not a member; `Settlement.status='voided'`; do **not** hard-delete (evidence).
3. For overrides naming non-members: set the offending transaction's `splitOverride = NULL` only after the **owner** confirms (it reverts to the household's effective ratio); otherwise leave and flag.
4. Notify affected victims (balance changed) — decision for product/legal if real data was touched.
5. Re-run `settleHouseholdMonth` for affected households via the new, guarded path.

**Verification (failing-first; repo style — `tests/integration/split-override-authz.test.ts`):**
```ts
import { afterEach, describe, expect, it } from "vitest";
import { createTestUser, cleanupUser } from "./helpers";
import { createHousehold } from "@/src/server/services/household-service";
import { createInvite, acceptInvite, equalShares, serializeInvite } from "@/src/server/services/invite-service";
import { createTransaction, updateTransaction } from "@/src/server/services/transaction-service";
import { settleHouseholdMonth } from "@/src/server/services/settlement-service";
import { getWhoOwesWhom } from "@/src/server/services/who-owes-service";
import { createRecurringDefinition } from "@/src/server/services/recurring-service";
import { prisma } from "@/src/server/db/prisma";

const hasDb = Boolean(process.env.DATABASE_URL);
const userIds: string[] = [];
afterEach(async () => { for (const id of userIds.splice(0)) await cleanupUser(id); });

describe.skipIf(!hasDb)("F-01 splitOverride must name only active members", () => {
  async function setup() {
    const a = await createTestUser("so-a"), b = await createTestUser("so-b"), victim = await createTestUser("so-v");
    userIds.push(a.user.id, b.user.id, victim.user.id);
    const hh = await createHousehold(a.user.id, { name: "Flat", currency: "EUR" });
    const inv = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, inv.id, equalShares([a.user.id, b.user.id]));
    const base = { type: "expense" as const, title: "x", amountMinor: "500000", accountId: a.account.id,
      categoryId: a.expenseCat.id, effectiveAt: new Date().toISOString(), householdId: hh.id };
    return { a, b, victim, hh, base };
  }

  // cross-user matrix: [label, build override]
  const bad = (a: string, v: string) => [
    ["outsider", [{ userId: a, shareBps: 0 }, { userId: v, shareBps: 10000 }]],
    ["unknown id", [{ userId: a, shareBps: 5000 }, { userId: "does-not-exist", shareBps: 5000 }]],
    ["negative share", [{ userId: a, shareBps: 15000 }, { userId: a, shareBps: -5000 }]],
    ["duplicate user", [{ userId: a, shareBps: 5000 }, { userId: a, shareBps: 5000 }]],
  ] as const;

  it.each(["outsider", "unknown id", "negative share", "duplicate user"])("create rejects %s", async (label) => {
    const { a, victim, base } = await setup();
    const [, shares] = bad(a.user.id, victim.user.id).find(([l]) => l === label)!;
    await expect(createTransaction(a.user.id, { ...base, splitOverride: [...shares] }))
      .rejects.toMatchObject({ code: "validation_error" });
  });

  it("update rejects outsider override and leaves row unchanged", async () => {
    const { a, victim, base } = await setup();
    const tx = await createTransaction(a.user.id, base);
    await expect(updateTransaction(a.user.id, tx.id, {
      splitOverride: [{ userId: a.user.id, shareBps: 0 }, { userId: victim.user.id, shareBps: 10000 }],
    })).rejects.toMatchObject({ code: "validation_error" });
    expect((await prisma.transaction.findUniqueOrThrow({ where: { id: tx.id } })).splitOverride).toBeNull();
  });

  it("recurring create rejects outsider override", async () => { /* same shape via createRecurringDefinition */ });

  it("settle never writes into a non-member ledger even if bad JSON pre-exists", async () => {
    const { a, victim, hh, base } = await setup();
    const tx = await createTransaction(a.user.id, base);
    // simulate legacy corrupt row by bypassing the service
    await prisma.transaction.update({ where: { id: tx.id }, data: { splitOverride: [
      { userId: a.user.id, shareBps: 0 }, { userId: victim.user.id, shareBps: 10000 }] } });
    const before = await prisma.transaction.count({ where: { userId: victim.user.id } });
    await expect(settleHouseholdMonth(a.user.id, hh.id, new Date().toISOString().slice(0, 7))).rejects.toBeTruthy();
    expect(await prisma.transaction.count({ where: { userId: victim.user.id } })).toBe(before);
    await expect(getWhoOwesWhom(a.user.id, hh.id, new Date().toISOString().slice(0, 7)))
      .resolves.toSatisfy((r: { memberLabels: Record<string, string> }) => !(victim.user.id in r.memberLabels));
  });

  it("invite response does not disclose user ids", async () => {
    const { a, victim, hh } = await setup();
    const inv = await createInvite(a.user.id, hh.id, victim.user.email!);
    expect(JSON.stringify(serializeInvite(inv as never))).not.toContain(victim.user.id);
  });
});
```
(Adjust function signatures to the real ones when committing; they follow `household-proxy-expenses.test.ts`.)

**Detection.** Log (structured, no PII) every `validation_error` from `assertSplitOverrideValid` with `actorId`, `householdId` — alert on >3/hour/user. Alert on any `settlement` transaction whose `userId` has no membership (nightly SQL = retro query 2). DB: scheduled `CHECK`-style SQL monitor until constraints land.
**Effort:** hotfix 0.5 d; tests 0.5 d; normalized table + composite FKs 3–5 d incl. backfill. **Rollout/risk:** hotfix is behavior-compatible for legitimate clients (UI sends member ids only); composite FKs may expose legacy violations → use `NOT VALID` then `VALIDATE`. **Residual:** a *legitimate* member can still assign any split among members (by design, see F-04/F-11).

---

## F-02 — E-mail trust / invite takeover (P1, SUSPECTED)

**Root cause.** E-mail from the IdP is treated as an identity key for invites; `email_verified` is never read; `User.email` not unique.
**Containment.** If Q1 shows unverified e-mails are possible: disable e-mail-based invite matching (token-only) via a feature flag; require the invite **token** for accept.
**Permanent fix.**
```ts
// auth.config.ts profile()
profile(p) {
  return { id: p.sub, name: p.name, email: p.email_verified === true ? p.email : null,
           emailVerified: p.email_verified === true ? new Date() : null, image: p.picture };
}
```
- Add `User.emailVerifiedAt DateTime?`; `upsertUserOnLogin` writes e-mail **only** when verified (never overwrite a verified e-mail with unverified).
- `createInvite` binds `inviteeUserId` only to users with `emailVerifiedAt != null`; `assertInviteeEmailMatch` requires verified.
- Unique partial index: `CREATE UNIQUE INDEX user_email_verified_uq ON "User"(lower(email)) WHERE "emailVerifiedAt" IS NOT NULL;` (resolve existing duplicates first — retro query in review §6.3).
- Prefer token-gated accept; keep "pending invites by e-mail" list only for verified e-mails.
**Data remediation.** Duplicate-e-mail users and accepted invites with e-mail mismatch → manual review; remove suspicious memberships (set `status='left'`, don't delete).
**Verification.** Unit test on `profile()` (unverified → email null); integration: user A with unverified claim cannot see/accept invite for that e-mail; two subjects, same e-mail, only the verified one binds.
**Detection.** Alert on `email` change between JWT refreshes for the same `oidcSubject`; IdP audit logs.
**Effort:** 1–2 d. **Rollout:** users whose IdP omits `email_verified` lose invites until they verify → make claim name configurable (`AUTH_OIDC_EMAIL_VERIFIED_CLAIM`) and test against your IdP first. **Residual:** a compromised *verified* mailbox.

---

## F-03 — Retroactive split-ratio rewrite (P1)

**Root cause.** `createSplitRatioVersion` accepts any `effectiveFrom`, mutates the current version's `effectiveTo`, never stales settlements, and nothing prevents overlap/inversion.
**Containment.** Server: reject `effectiveFrom < max(startOfCurrentUtcMonth, latestVersion.effectiveFrom, endOfLatestNonVoidedSettlementMonth)`. (Past rewrites are then impossible without an explicit, audited admin flow.)
**Permanent fix.**
```ts
// household-service.ts createSplitRatioVersion
const latest = await tx.splitRatioVersion.findFirstOrThrow({ where: { householdId, effectiveTo: null } });
const lastSettled = await tx.settlement.findFirst({
  where: { householdId, status: { in: ["active", "stale"] } }, orderBy: { yearMonth: "desc" } });
const floor = maxDate(latest.effectiveFrom, startOfUtcMonth(new Date()), lastSettled ? endOfUtcMonth(lastSettled.yearMonth) : EPOCH);
if (from < floor) throw new ServiceError("validation_error", "Split ratios cannot change retroactively");
```
- DB: prevent overlaps/inversion
```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "SplitRatioVersion" ADD CONSTRAINT split_range_valid CHECK ("effectiveTo" IS NULL OR "effectiveTo" > "effectiveFrom");
ALTER TABLE "SplitRatioVersion" ADD CONSTRAINT split_no_overlap
  EXCLUDE USING gist ("householdId" WITH =, tstzrange("effectiveFrom", COALESCE("effectiveTo",'infinity')) WITH &&);
```
(`timestamp(3)` columns → use `tsrange`; verify column type in the migration.)
- If a controlled retro-change is a real requirement (Q4), implement as an explicit "restate months" action: requires **all** active members' confirmation, voids affected settlements, writes an audit event (F-04).
- Remove the mutation from `ensureSplitCoversDate` read path (do it once at household creation / on demand in a write path).
**Data remediation.** Use retro queries (review §6.4); for inverted/overlapping rows reconstruct from `createdAt` ordering and member confirmation; stale affected settlements.
**Verification.** Integration: member B posts `effectiveFrom` = 6 months ago → `validation_error`; ratio change in current month stales nothing in past; DB-level: direct `INSERT` of an overlapping row is rejected by the exclusion constraint. Property test: for random ordered inserts, `getEffectiveShares` is single-valued for any timestamp.
**Detection.** Audit event `split_ratio.created` with `effectiveFrom` delta > 0 days in the past; alert.
**Effort:** 2 d (+1 d migration validation). **Rollout:** existing overlapping rows block the exclusion constraint → fix data first. **Residual:** a member can still change the *future* ratio unilaterally (flat model, Q4).

---

## F-04 — Cross-member mutation without audit / recovery (P1)

**Root cause.** Authorization model is flat and mutations are destructive; there is no history.
**Containment.** (a) Hard-delete → soft-delete using the existing `voidedAt` column (all list/balance paths already filter `voidedAt: null`; `voidTransfer` already works this way). (b) Structured log line per mutation (`actor`, `owner`, `txId`, `action`, `householdId`) — temporary until audit table.
**Permanent fix.**
```prisma
model AuditEvent {
  id          String   @id @default(cuid())
  at          DateTime @default(now())
  actorUserId String               // no FK: survives user deletion; pseudonymize on erasure
  action      String               // transaction.update | .delete | .proxy_create | split_ratio.create | membership.remove | settlement.create | ...
  entityType  String
  entityId    String
  householdId String?
  ownerUserId String?
  before      Json?
  after       Json?
  @@index([entityType, entityId])
  @@index([ownerUserId, at])
  @@index([householdId, at])
}
```
Write the event **inside the same `$transaction`** as the mutation (`before` = row selected `FOR UPDATE` first, which also fixes lost updates). REVOKE `UPDATE, DELETE` on `AuditEvent` from the runtime role (F-14) → append-only.
```diff
--- a/src/server/services/transaction-service.ts  (deleteTransaction)
-  await db.transaction.delete({ where: { id } });
+  await db.$transaction(async (t) => {
+    const before = await t.transaction.findUniqueOrThrow({ where: { id } });
+    await t.transaction.update({ where: { id }, data: { voidedAt: new Date(), updatedByUserId: actorUserId } });
+    await t.auditEvent.create({ data: { actorUserId, action: "transaction.delete", entityType: "transaction",
+      entityId: id, householdId: before.householdId, ownerUserId: before.userId, before: toAuditJson(before) } });
+    await markSettlementsStale(t, before);
+  });
```
Consequence: deleting a recurring-generated transaction no longer cascades to its `RecurringOccurrence`, so the rule no longer silently regenerates it (also resolves F-07c; document that to stop a rule you delete the rule).
- Restrict co-member mutation to `expense` type, not `income`/`settlement` (spec 007 FR-004 says expenses): in `canSharedListMutateTransaction` add `tx.type === "expense"` for the non-owner branch (requires `type` in `SharedListTxFields`).
- Surface attribution in the UI (already partially: `lastUpdatedBy`) and add an owner-visible "activity" feed from `AuditEvent` (product decision on notifications — FR-015).
**Data remediation.** None possible for history; backfill nothing. Start of audit coverage = deploy date (record this).
**Verification.** Tests: co-member delete → row still exists with `voidedAt`, an `AuditEvent` with `before` snapshot exists, owner `listTransactions` hides it, balances recompute; co-member cannot mutate `income`; owner can restore via a `restore` action (audit logged). Matrix over {owner, co-member, proxy author, former member, outsider} × {update, delete}.
**Detection.** Dashboard of `AuditEvent` where `actorUserId <> ownerUserId`; alert on bursts (>20 in 10 min/user).
**Effort:** 3–4 d. **Rollout/risk:** migrations additive; soft-delete changes `delete` semantics for API consumers (still 204) — verify counting queries exclude `voidedAt`. **Residual:** a hostile member can still void records (now visible and reversible).

---

## F-05 — Former member mutates own household-tagged rows (P2)

**Fix.** In `canSharedListMutateTransaction`, replace the unconditional owner shortcut:
```ts
if (actorUserId === tx.userId) {
  if (!tx.householdId) return true;
  const m = await prisma.householdMembership.findFirst({ where: { householdId: tx.householdId, userId: actorUserId, status: "active" } });
  return Boolean(m);      // former members: read-only on household-tagged rows
}
```
Allow a narrow escape: owner may *untag* (`householdId: null`) only if the month has no active/stale settlement and the row isn't in a settlement. **Test:** leave household → PATCH amount/delete → `forbidden`; PATCH untag in unsettled month → ok. **Detection:** retro SQL (review §6.6 F-05). **Effort** 0.5 d. **Residual:** none for this path.

---

## F-06 — Settlement concurrency (P2)

**Fix.** (1) Partial unique index so two live settlements per month cannot coexist; (2) move the reads inside the transaction under a per-month lock.
```sql
CREATE UNIQUE INDEX settlement_one_live_per_month ON "Settlement" ("householdId","yearMonth")
  WHERE status IN ('active','stale');
```
(Add via `prisma migrate dev --create-only` and hand-edit; Prisma cannot express partial indexes — keep it in the migration SQL and note drift tooling.) In code, catch `P2002` → `ServiceError("conflict", "Settlement already in progress")`. Replace read-before-tx with `prisma.$transaction(async (t) => { await t.$executeRaw\`SELECT pg_advisory_xact_lock(hashtextextended(${householdId + ":" + yearMonth}, 0))\`; …read, compute, write… }, { isolationLevel: "Serializable" })` (retry on `P2034`). The repo currently uses one `$queryRaw` (`category-service.ts:136`) — allow-list the new one in lint.
**Data remediation:** retro SQL (review §6.6); void duplicates (keep newest), restate ledger rows via `voidedAt`.
**Test (concurrency recipe):** `await Promise.allSettled([settleHouseholdMonth(a,hh,ym), settleHouseholdMonth(b,hh,ym)])` → exactly one fulfilled or two sequential with the first `voided`; assert `count(Settlement status in active/stale) === 1` and per-user settlement tx sum equals one obligation set. Run 20 iterations in CI.
**Effort** 1 d. **Risk:** serializable retries under load (low volume).

---

## F-07 — Recurring: poison pill, validation, regeneration (P2)

**Fix.** (a) `assertSplitOverrideValid` (F-01) for create/patch; (b) isolate failures:
```ts
for (const def of due) {
  try { await processDueMonthsForDefinition(def, …); results.ok++; }
  catch (err) { results.failed.push({ id: def.id }); logger.error({ definitionId: def.id, code: errCode(err) }, "recurring definition failed"); }
}
return results; // route returns 200 with counts; alert on failed>0
```
(c) After F-04 soft-delete, regeneration-after-delete stops; (d) restrict `ownerUserId` reassignment to the current owner (not any co-member) or require owner's confirmation — Q4. (e) Add `activeDeadlineSeconds: 900` and `ttlSecondsAfterFinished` to the CronJob.
**Data remediation:** retro SQL for negative/unknown shares (review §6.6) → fix definitions.
**Tests:** a definition with corrupt override does not stop other definitions; run-all idempotent (two runs → one occurrence per month); cross-user patch of `ownerUserId`.
**Effort** 1 d.

---

## F-08 — Session lifecycle (P2)

**Fix.**
```ts
// auth.config.ts
session: { strategy: "jwt", maxAge: 8 * 60 * 60, updateAge: 15 * 60 },
```
- Add `User.sessionsValidAfter DateTime?` and `User.disabledAt DateTime?`. In `jwt` callback store `token.iat`; in `requireUser` (which already loads the DB user) reject if `disabledAt` set or `token.iat*1000 < sessionsValidAfter`. Expose `iat` via `session` callback.
- Stop resurrecting users: upsert only when `account` is present (fresh sign-in); on refresh use `findUnique({oidcSubject})`; if missing → `token.error = "UserMissing"` → sign-out. Keep the wiped-DB behavior by redirecting to sign-in (the same redirect-loop guard).
- Add "sign out everywhere" (`sessionsValidAfter = now()`), and an admin SQL runbook for offboarding.
**Test:** user with `disabledAt` → `requireUser` throws `unauthorized`; token older than `sessionsValidAfter` rejected; deleted user is not recreated.
**Effort** 1–2 d. **Risk:** shorter sessions → more logins; tune. **Residual:** within `maxAge` of IdP deprovisioning unless IdP back-channel logout is added.

---

## F-09 / F-11 — Disclosure and flat authority (P2)

* `/members/:id/accounts|categories`: return only accounts the owner **marked shareable** (`Account.sharedWithHouseholds Boolean @default(false)`), plus the settlement default; otherwise omit names (`{id, currency}` only). Needs product decision.
* E-mail exposure: return `displayName` and an obfuscated e-mail (`a***@example.com`) except to the household creator; keep full e-mail only for pending-invite UX to the inviter.
* Remove `inviteeUserId` from `serializeInvite` (F-01).
* Authority (Q4): introduce `HouseholdMembership.role ('owner'|'member')`; owner-only: remove member, cancel invite, retro restatement; invitee's `shares` on accept become a **proposal** requiring owner/members confirmation. Add `POST /invites/:id/cancel` (status `cancelled` already exists). Until decided: log + audit (F-04) and require that the *removed* member's months are settled (already) **and** that the remover is not removing the creator.
**Tests:** matrix of roles × {remove, cancel, change ratio}; DTO snapshot tests asserting absent fields (no e-mail/ids). **Effort** 3–5 d (with UI). **Decision owner:** product.

---

## F-10 — Rate limits / quotas (P2)

**Fix.** Edge first (ingress annotations, e.g. `nginx.ingress.kubernetes.io/limit-rps`), then app-level per-user limits:
```ts
// src/server/api/rate-limit.ts — token bucket keyed by userId (single replica); swap store for Postgres/Redis when scaling out
export function limit(key: string, { burst, perMin }: { burst: number; perMin: number }) { /* … */ }
// in route: if (!limit(`invite:${user.id}`, { burst: 5, perMin: 10 })) return jsonError("rate_limited", 429) /* add "rate_limited" → 429 to ApiErrorCode/STATUS_BY_CODE in src/server/api/http.ts */
```
Quotas (service level): ≤20 pending invites/household, ≤50 invites/user/day, ≤10 households/user, ≤200 accounts, ≤100k transactions; import: ≤3 concurrent/user and a wall-clock budget in the parser. Bound amount digits in Zod (`/^-?\d{1,16}$/`) — shared with F-12. Uniform invite response whether or not the e-mail has an account (no `inviteeUserId`, constant timing not required).
**Tests:** 11th invite in a minute → 429; 21st pending invite → `validation_error`. **Detection:** 429 and quota-hit counters. **Effort** 2 d.

---

## F-12 — Money correctness (P2)

**Fix.**
1. Single source of truth: `src/lib/currency-digits.ts` exporting `minorDigits(code)` and `toMinorString(major: string, code)` (string-based, no float), imported by the server `currency-service` **and** all five client dialogs (delete the 4 divergent `majorToMinorString`).
2. Zod: `MoneyMinorSchema = z.string().regex(/^-?\d{1,16}$/)`; `PositiveMoneyMinorSchema` additionally `> 0`; replace every `z.union([z.string(), z.number()])` amount in `schemas.ts:118-175` (reject JSON numbers > 2^53 anyway). `effectiveAt`: `z.coerce.date().min(2000-01-01).max(now+5y)` (domain decision on the window).
3. DB: `CHECK ("amountMinor" BETWEEN -999999999999999 AND 999999999999999)`; same for `SettlementTransfer`, `Account.openingBalanceMinor`.
4. Charts: stop `Number()` on BigInt; use scaled `bigint → number` only for pixel ratios after dividing by the max (`Number(x * 10000n / max) / 10000`).
**Tests (BigInt):** table-driven `toMinorString` for EUR/JPY/KWD incl. `"0.005"`, `"1,5"`, `"-0.1"`; property: `fromMinor(toMinor(x)) === x`; overflow: amount `9223372036854775807` rejected at the boundary (400), not 500; settlement sum of two max-valid amounts fits `BigInt`. **Retro SQL:** review §6.6 F-12. **Effort** 2–3 d.

---

## F-13 — CI / supply chain (P2)

| Change | Sketch |
|---|---|
| Run DB authz tests | `jobs.app.services.postgres: {image: postgres:18@sha256:…, env: …, ports: [5432], options: --health-cmd pg_isready}`; `env: DATABASE_URL`; `pnpm prisma migrate deploy && pnpm vitest run tests/integration` |
| Pin actions | Renovate `extends: ["helpers:pinGitHubActionDigests"]`; one-off `pinact` run |
| Cooldown | `renovate.json`: replace `"minimumReleaseAge": null` with `"3 days"` (7 for majors); automerge only `devDependencies` + patch; keep `osvVulnerabilityAlerts` |
| SCA / SAST / secrets | `pnpm audit --prod --audit-level=high` **and** `osv-scanner`; CodeQL (JS/TS); `gitleaks`; `trivy image` on the built image (fail on HIGH fixable) |
| Provenance | `docker/build-push-action` `provenance: mode=max`, `sbom: true`; `cosign sign --yes` keyless; chart `image.digest` instead of tag |
| Release gate | Branch protection: required checks (unit + DB + chart + scans); publish job `environment: production` with manual approval (or at least for non-patch) |
| `npx --yes renovate@44` in workflow | pin exact version/digest; scope PAT minimally |
**Verification:** a deliberately vulnerable test dependency fails the audit job; a PR reintroducing F-01 fails the DB suite. **Effort** 2–3 d. **Residual:** zero-day in a dependency within cooldown.

---

## F-14 — DB posture (P2)

1. Pin the image: `postgresql.image.tag: "<18.x.y-debian-12-r?>"` + `digest`; stop using `latest` (verify the exact tag exists in your registry; the unpacked subchart default is `bitnami/postgresql:latest`). Consider CloudNativePG (already assumed by `database-url.ts`) for HA/backups/PITR.
2. `postgresql.primary.networkPolicy.allowExternal: false` and label app + cron pods with the client label the subchart expects, or add `extraIngress` from the app pod selector only. Enable the app NetworkPolicy by default (`networkPolicy.enabled: true`) with explicit egress (DNS, DB, IdP, SMTP).
3. TLS: `postgresql.tls.enabled=true` (cert-manager) + `sslmode=verify-full&sslrootcert=…`; in `prisma.ts` default to verification **on** in production (`rejectUnauthorized: true`) with an explicit opt-out env.
4. Role separation: `tracker_migrator` (owner, runs `CREATE SCHEMA`/`migrate deploy` in a Helm pre-upgrade **Job**, not in the app entrypoint) and `tracker_app` (DML only):
```sql
CREATE ROLE tracker_app LOGIN PASSWORD '…' NOSUPERUSER NOCREATEDB NOCREATEROLE;
GRANT USAGE ON SCHEMA tracker TO tracker_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA tracker TO tracker_app;
ALTER DEFAULT PRIVILEGES FOR ROLE tracker_migrator IN SCHEMA tracker GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO tracker_app;
REVOKE UPDATE,DELETE ON "AuditEvent" FROM tracker_app;
```
5. Backups: `postgresql.backup.cronjob.enabled=true` (subchart feature) or CNPG `Backup`/`ScheduledBackup`; **restore drill** documented and run quarterly.
6. Passwords via `existingSecret` (not `--set`); rotate.
**Verification:** `helm template` unit tests in `tests/chart/*` assert no `latest`, NetworkPolicy present, `allowExternal=false`; in-cluster test pod without label cannot connect to 5432; app role cannot `DROP TABLE`. **Effort** 3–5 d. **Rollout:** role split needs a maintenance window; take a backup first.

---

## F-15 — Privacy lifecycle (P2)

* Define erasure semantics for shared ledgers (decision): **anonymize** the user (`email`/`displayName` → null/“Former member”, `oidcSubject` tombstone, `disabledAt`), keep amounts for co-members' books. Implement `DELETE /api/v1/me` → soft anonymize + sign-out; change `Restrict` FKs only if hard delete is required.
* Export: `GET /api/v1/me/export` (JSON of own accounts/categories/transactions/recurring/memberships, excluding other users' PII).
* Retention: `AuditEvent` ≥ N months (decision); voided rows purge policy.
* Logging: redact recipient in `[mail]` log (`a***@d***`), never log the HTML body/link; wrap `console.error(err)` in a logger that drops `meta`/arguments; add `LOG_LEVEL`.
**Tests:** anonymize → `User` has no PII, other members' ledgers intact, user cannot sign in again; export contains no foreign user data. **Effort** 4–6 d. **Decision owner:** legal/product (Q3).

---

## P3 items

| ID | Fix | Test | Effort |
|---|---|---|---|
| F-16 | Add `app.kubernetes.io/component: web` to Deployment pod labels and Service selector (keep `selectorLabels` stable for existing releases? — **selector is immutable on Deployment**: add the label to the *Service* selector and pod template only, leave the Deployment selector unchanged); add a readiness probe or `automountServiceAccountToken:false` to the CronJob | `helm template` test: Service selector does not match CronJob pod labels | 1 h |
| F-17 | Origin check helper for non-GET `/api/v1` (compare `Origin`/`Sec-Fetch-Site` to `AUTH_URL` host; allow missing for non-browser); require `Content-Type: application/json`; CSP with nonces (`script-src 'self' 'nonce-…'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`) per Next 16 CSP guide; migrate `middleware.ts` → `proxy.ts` (codemod from v16 upgrade doc) | POST with foreign Origin → 403; CSP header snapshot | 1–2 d |
| F-18 | Make `confirmCsvImport` one DB transaction (accounts/categories + rows) with an `ImportBatch(id, userId, fileSha256, createdAt)` unique `(userId,fileSha256)` for idempotency; pair transfers by `(date, abs amount, opposite sign, distinct accounts)` and require user confirmation for ambiguous pairs | re-import same file → 409; mid-batch failure → no partial rows | 2 d |
| F-19 | Replace deny-list by validation (length, control chars, Unicode normalization) + output encoding (already React); never put ids in user-visible strings (`Pay ${userId}` → `Settlement payment`); `jsonError` allow-list of messages by code, never raw `Error.message` for 500; logger redaction | unit: 500 response contains no internals | 1 d |
| F-20 | `.gitignore`/`.dockerignore`: `excel-data.txt`, `*.local.*`, `/data`; move the file out of the repo; run `gitleaks` pre-commit; `existingSecret` for DB password; validate `SCHEMA_NAME` against `^[a-z_][a-z0-9_]*$` in entrypoint | entrypoint test with hostile schema name exits non-zero (`tests/chart/entrypoint.test.ts`) | 2 h |
| F-21 | Keep `trustHost` but fail startup in production when `AUTH_URL` is unset (assert in `env.ts`); document | env-validation unit test | 1 h |

---

## 4. Verification framework (applies to all fixes)

1. **Cross-user matrix helper** `tests/integration/authz-matrix.ts`: actors `{owner, coMember, proxyAuthor, formerMember, invitee, outsider, anon}` × operations (every service function taking an id) with an expected-outcome table; one `it.each` per resource. New route or service function without a matrix row fails a meta-test that diffs `app/api/**/route.ts` against the matrix registry.
2. **Payload-id fuzz:** for each write DTO, replace every `*Id`/`userId` field with another tenant's id; assert `forbidden|not_found|validation_error` and **no row written** (`count` before/after).
3. **Concurrency recipe:** `Promise.allSettled` ×N with deterministic assertions on uniqueness invariants; repeat 20×.
4. **BigInt/money:** boundary tests at `0`, `±1`, `2^53±1`, `10^15`, `2^63-1`; currency digit matrix `{0,2,3}`.
5. **DB constraint tests:** raw `prisma.$executeRaw` inserts violating FKs/CHECK/EXCLUDE must throw.
6. **CI:** all of the above run against a Postgres service container (F-13); required for merge.

## 5. Security definition of done (per PR touching data access)

- [ ] Every identifier from the request (path, query, **body**) is authorized or validated against the actor's tenant; negative test added.
- [ ] New table/column references a tenant via FK **or** has a documented, tested reason not to; composite FK where ownership matters.
- [ ] Money paths: BigInt only, bounded input, currency digits from the shared module; no `Number()` on money.
- [ ] Mutations of financial records write an `AuditEvent` in the same transaction; deletes are soft.
- [ ] No PII/ids/secrets in logs, errors, or user-visible strings.
- [ ] Cross-user matrix updated; DB-backed suite green in CI; `pnpm audit`/OSV/gitleaks green.
- [ ] Constitution principles I–V checked (call out any exception in the PR).
- [ ] Migrations: expand/contract, `NOT VALID` → `VALIDATE`, rollback noted, tested on a copy of production-shaped data.
- [ ] Docs: rationale recorded in the spec/ADR if the authority model (Q4) is touched.

## 6. Residual risk after the plan

* Flat authority within a household remains a **trust assumption** until Q4 produces roles; mitigated by audit + soft-delete + notifications.
* No RLS: composite FKs and the validator cover the known classes; evaluate Postgres RLS (`SET LOCAL app.user_id`) only if a second app or direct SQL access appears.
* IdP compromise and the validity window of JWTs (bounded by F-08 `maxAge`).
* Dependency zero-days inside the Renovate cooldown; mitigated by image scan + fast patch path.
* Not yet verified live: F-01/F-03/F-06 PoCs, advisory status of the pinned dependencies, and cluster NetworkPolicy behavior — schedule these as the first tasks of Phase 0.
