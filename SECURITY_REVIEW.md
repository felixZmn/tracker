# Security Review — `tracker`

| | |
|---|---|
| Date | 2026-12-08 |
| Reviewer role | Senior AppSec (defensive, authorized, **read-only static review**) |
| Target | `/home/felix/code/tracker` — Next.js 16.4.5 App Router, `next-auth` 5.0.0-beta.32 (OIDC, JWT sessions), Prisma 7 + `@prisma/adapter-pg`, Postgres, Helm chart |
| Method | Source/IaC/CI reading only. Next.js docs in `node_modules/next/dist/docs/` read first (middleware/proxy, route handlers, server actions, data-security, v16 upgrade notes); `@auth/core@0.41.3` read from `node_modules/.pnpm`. |
| **Not done** | **No live reproduction** (no Node/Docker/Postgres in the review sandbox). **No dependency-advisory lookup** (no CVE is asserted anywhere in this report). `.env` and `excel-data.txt` were **not** opened. |

**Confidence vocabulary.** `CONFIRMED` = complete static trace entry point → sink with no intervening control found; *not executed*. `SUSPECTED` = depends on an external fact (IdP behaviour, deployment, library internals I could not run) or on a trace I could not complete.
**Severity (assumed, as the brief's rubric was not re-readable after context compaction).** P0 = any authenticated user can read/write another tenant's financial data with low effort. P1 = serious integrity/confidentiality failure needing a precondition, or by-design flaw with no audit/recovery. P2 = limited blast radius or defense-in-depth gap. P3 = hygiene.
**Checklist lettering.** The A–I lettering in §7 is my reconstruction by topic; map by content if your labels differ.

---

## 1. Executive summary

The codebase is disciplined in the common paths: all 52 HTTP handlers (41 route files) sit behind `requireUser` / `requireHouseholdMember` / scheduler bearer; every Prisma query for personal data is scoped by `userId`; money is `BigInt` end to end server-side; no XSS sink, no raw-SQL injection, container and chart are hardened. **The weakness is a single recurring pattern: IDs that arrive inside JSON payloads (`splitOverride[].userId`, `ownerUserId`, `effectiveFrom`) are trusted after the *caller* has been authorized, and there is no database-level tenancy backstop (no RLS, no composite FKs).**

| # | Headline | Sev |
|---|---|---|
| F-01 | Any signed-in user can write forged `settlement` transactions into **any other user's ledger** and read that user's name/e-mail, by naming them in an unvalidated `splitOverride`. Victim ID is obtainable from the invite API. | **P0** |
| F-02 | OIDC `email` is trusted without `email_verified`; invites bind and match by e-mail → household takeover if the IdP permits unverified/changed e-mail. | P1 (SUSPECTED) |
| F-03 | Any member can retroactively rewrite the household split ratio for any past date; settled months are not staled; no audit. | P1 |
| F-04 | Cross-member edit/**hard-delete** with no audit trail or notification (Constitution III: recoverable/auditable). | P1 |
| F-05–F-15 | Former-member write access, settlement race, recurring poison pill, no session revocation, over-disclosure, no rate limits, flat authority, money-unit divergence, CI/supply-chain, DB posture, privacy lifecycle. | P2 |
| F-16–F-21 | Service selector includes CronJob pods, CSRF/CSP depth, CSV import non-atomicity, sanitizer/logging, repo hygiene, misc. | P3 |

**Go/no-go view:** F-01 should be fixed (or `splitOverride` rejected server-side) before the next release; F-02 needs one fact from you (IdP behaviour) to rate; F-03/F-04 need a product decision on the authority model but have cheap containments.

**Escalation trigger check:** the app records bookkeeping entries only; there is no payment API, bank link, or money movement. Escalation clause not triggered.

---

## 2. Scope, methodology, coverage

**In scope read:** `middleware.ts`, `next.config.ts`, `src/server/{auth,services,domain,api,db,mail}/**`, `src/lib/**`, `prisma/schema.prisma`, `app/**` (41 route files + all `(app)` pages/layouts + sign-in), client money components, `Dockerfile`, `scripts/docker-entrypoint.sh`, `charts/tracker/**` (incl. unpacked `postgresql-18.10.0.tgz` values), `.github/workflows/*`, `renovate.json`, `pnpm-workspace.yaml`, `.npmrc`, `.env.example` (placeholders only), specs 007/020, constitution.

| Area | Coverage | Gap |
|---|---|---|
| Route inventory & gates | Complete (52 handlers) | — |
| Isolation (query-by-query) | Complete for all services | Not executed |
| CSV import | Parser, plan, confirm | Parser CPU cost not measured |
| Recurring/scheduler | Services, route, CronJob | No run under load |
| Settlement/split | Services + domain math | No concurrency repro |
| Auth | Config, callbacks, guards, Auth.js core flow | IdP config unknown |
| Platform | Image, entrypoint, chart, subchart defaults | No cluster, no live NetworkPolicy test |
| Supply chain | Lockfile versions, CI, Renovate | **No advisory/CVE lookup; no SBOM/scan** |
| Client | Money conversion, redirect safety, XSS sinks | No browser testing |
| Tests | Read integration/unit test patterns | **Not run** |

**Uncovered / to do next:** live PoC of F-01/F-03/F-06 on a scratch DB; `pnpm audit`/OSV on `pnpm-lock.yaml`; image scan of the built image; cluster-side NetworkPolicy verification; IdP configuration review.

---

## 3. Attack surface and data flow

### 3.1 Entry-point inventory (52 handlers / 41 files + 4 non-HTTP)

| Group | Handlers | Gate | Notes |
|---|---|---|---|
| `/api/auth/[...nextauth]` | GET, POST | Auth.js | `trustHost: true` (`auth.config.ts:51`); callback URL origin from `AUTH_URL` |
| `/api/health` | GET | none (intended) | |
| `/api/internal/recurring/run-all` | POST | `requireSchedulerBearer` (SHA-256 + `timingSafeEqual`; 404 on public host in prod) | CronJob caller |
| `/api/v1/accounts*`, `categories*`, `me*`, `transfers`, `dashboard/*` (4), `imports/*` (2) | 18 | `requireUser`, user-scoped queries | |
| `/api/v1/transactions`, `/[id]` | GET/POST, GET/PATCH/DELETE | `requireUser` + service authz | **F-01** |
| `/api/v1/recurring`, `/[id]` | GET/POST, PATCH/DELETE | `requireUser` + service authz | F-07 |
| `/api/v1/households*` (create/list, members, member accounts/categories, remove member, split-ratios, settlements, invites POST, dashboard ×6) | 17 | `requireUser`/`requireHouseholdMember` | F-01/03/09/11 |
| `/api/v1/invites/*` (pending, get, accept, decline, token get, token accept) | 6 | `requireUser` + invitee match | F-02 |
| Non-HTTP | CronJob → run-all; container entrypoint (`CREATE SCHEMA`, `prisma migrate deploy` every start); GitHub Actions publish to ghcr.io; Renovate | | F-13/14 |

`middleware.ts` matcher: `/dashboard`, `/households`, `/settings`, `/api/v1`. It returns 401 JSON for `/api/v1`. Every handler **additionally** self-gates, so the matcher is not the only control (positive).

### 3.2 Flow A — CSV import → Postgres

```mermaid
flowchart LR
  U[User browser] -->|multipart ≤2MB| P[/api/v1/imports/preview/]
  P --> G{requireUser}
  G --> D[csv-import.ts parse + validate<br/>≤5000 rows, German amounts → BigInt minor]
  D --> PL[buildImportPlan<br/>transfer pairing by title|date|abs amount]
  PL -->|plan JSON| U
  U -->|confirm plan| C[/api/v1/imports/confirm/]
  C --> G2{requireUser + household member?}
  G2 --> S[import-service.confirmCsvImport<br/>per-row createTransaction / createTransfer<br/>+ auto-create accounts/categories]
  S --> DB[(Postgres)]
```
Trust boundaries crossed: file bytes (untrusted) → parser → plan returned to client → **client-supplied plan** posted back → service. The confirm step re-validates through the normal service paths (account/category ownership enforced there), so a tampered plan cannot cross tenants except via the F-01 `splitOverride` path if the plan carries one (it does not; import rows have no override).

### 3.3 Flow B — scheduler → recurring → transactions → dashboards/settlements

```mermaid
flowchart LR
  CJ[CronJob pod<br/>bearer secret] -->|POST| R[/internal/recurring/run-all/]
  R --> GB{requireSchedulerBearer}
  GB --> A[runAllDueRecurring<br/>NO per-definition try/catch]
  A --> PD[processDueMonthsForDefinition<br/>prev+current month catch-up]
  PD --> OC[RecurringOccurrence<br/>unique definitionId,yearMonth]
  PD --> TX[Transaction<br/>userId=owner, createdVia=system?]
  TX --> DASH[balances / cashflow / trends]
  TX --> WO[who-owes-whom live compute]
  WO --> ST[settleHouseholdMonth<br/>writes 2 settlement Tx per obligation<br/>into each affected user's ledger]
```
`Transaction.recurringOccurrence` is `onDelete: Cascade` → deleting a generated transaction deletes its occurrence row → next run regenerates (F-07).

---

## 4. Isolation mechanism and truth table

**Mechanism.** No `tenant_id`, no RLS, no composite FKs. Isolation = per-query `where: { userId }` for personal data, and `requireHouseholdMember` / `getHouseholdForMember` / `assertActiveCoMembers` (`HouseholdMembership.status = active`) for household data. Referential integrity does not encode "this account belongs to that user" or "this share names a member". Any service that forgets a check has no second line of defence.

**Roles:** `owner` (row `userId`), `active co-member`, `proxy author` (`createdByUserId ≠ userId`, `createdViaProxy`), `former member (status=left)`, `invitee`, `outsider (authenticated)`, `anon`.

**Legend:** ✅ enforced · ⚠ weak/by-design gap · ❌ missing · ∅ N/A

| Resource / operation | anon | outsider | invitee | former member | co-member | owner | Evidence |
|---|---|---|---|---|---|---|---|
| Account CRUD / default / balances | ✅ 401 | ✅ (userId scope) | ✅ | ✅ | ⚠ names listed via `/members/:id/accounts` (F-09) | ✅ | `account-service`, route files |
| Category CRUD / trends | ✅ | ✅ | ✅ | ✅ | ⚠ names via `/members/:id/categories` | ✅ | `category-service` |
| Transaction **list** | ✅ | ✅ own only | ✅ | ✅ own only | ✅ via household dashboard only | ✅ | `transaction-service.listTransactions` |
| Transaction **create** (own) | ✅ | ✅ | ∅ | ✅ | ✅ | ✅ | account/category checked against *owner* |
| Transaction create **for another** (`ownerUserId`) | ✅ | ✅ `assertActiveCoMembers` | ✅ | ✅ | ⚠ allowed by design, no notification/audit (F-04) | ∅ | `household-proxy-authz.ts:11` |
| Transaction create with `splitOverride[].userId` | ✅ | ❌ **any user id accepted** | ❌ | ❌ | ❌ | ❌ | `transaction-service.ts:269-278` (**F-01**) |
| Transaction get/patch/delete | ✅ | ✅ loaded then authz (`getTransactionForActor`) | ✅ | ❌ own rows still mutable (F-05) | ⚠ any household-tagged row, any type (F-04) | ✅ | `household-proxy-authz.ts:56-88` |
| Transfer create/void | ✅ | ✅ both accounts `userId`-scoped | ✅ | ✅ | ✅ | ✅ | `transfer-service` |
| Recurring list | ✅ | ✅ | ✅ | ✅ | ⚠ sees all household definitions | ✅ | `recurring-service.ts:109` |
| Recurring create/patch/delete | ✅ | ✅ | ✅ | ✅ | ⚠ membership-only authz for household rules; `splitOverride` sum-only (F-07) | ✅ | `assertRecurringAuthz` |
| Household read / members / roster | ✅ | ✅ 403/404 | ✅ | ✅ (status filter) | ✅ (emails exposed) | ✅ | `getHouseholdForMember` |
| Split-ratio create | ✅ | ✅ | ✅ | ✅ | ❌ any member, any `effectiveFrom` (F-03) | — | `household-service.ts:213-275` |
| Member removal | ✅ | ✅ | ✅ | ✅ | ⚠ any member can remove any member incl. creator (F-11) | — | `membership-service` |
| Settle month | ✅ | ✅ | ✅ | ✅ | ❌ writes into ledgers of **any user id in obligations** (F-01); race (F-06) | — | `settlement-service.ts:60-215` |
| who-owes / get settlement | ✅ | ✅ | ✅ | ✅ | ❌ returns name/e-mail of any user id named in an override (F-01b) | — | `who-owes-service.ts:101-103`, `settlement-service.ts:36-47` |
| Invites: create | ✅ | ✅ | ∅ | ✅ | ⚠ no rate limit, returns `inviteeUserId` (F-01a/F-10) | — | `invite-service.ts:210-282,381-391` |
| Invites: accept/decline | ✅ | ✅ invitee match by `inviteeUserId` **or e-mail** | ⚠ e-mail trust (F-02) | ✅ | ∅ | ∅ | `invite-service.ts:39-65,118-209` |
| CSV import | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | `import-service` |
| Scheduler endpoint | ✅ bearer | ✅ | ✅ | ✅ | ✅ | ✅ | `scheduler-auth.ts` |

**Result:** cross-tenant isolation holds for every flow **except** payload-borne user IDs (row 7, 18, 19). Everything else fails closed.

---

## 5. Threat model

| Actor | Capability | Targets | Top abuse cases | Findings |
|---|---|---|---|---|
| T1 Anonymous internet | HTTP only | auth, scheduler, health | Brute scheduler bearer; probe `/api/internal`; sign-in open redirect | Mitigated (404 on public host, 64-char secret, `safeCallbackUrl`) |
| T2 Authenticated stranger (any OIDC user) | Valid session | other users' ledgers | Harvest victim id → forged settlement; PII oracle; invite-mail relay | F-01, F-10 |
| T3 Invitee / spoofed identity | Controls an e-mail claim | pending invites | Join a household via unverified e-mail | F-02 |
| T4 Hostile household member | Legit membership | co-members' data | Rewrite split history; edit/delete others' tx; eject members; poison settlement | F-03, F-04, F-07, F-11, F-12 |
| T5 Former member | Cookie, knowledge | household totals | Edit own tagged tx after leaving | F-05 |
| T6 Stolen/stale session | JWT up to 30 days | everything of one user | No revocation; deleted user auto-recreated | F-08 |
| T7 Malicious CSV author | A file the user imports | parser | CPU, huge digit strings | F-18 (caps present) |
| T8 Supply chain | Compromised dep/action | build → ghcr → cluster | Renovate automerge + auto-publish | F-13 |
| T9 Other in-cluster pod | Network reachability | Postgres 5432, app | `allowExternal: true`, cleartext | F-14 |
| T10 Operator/insider | DB or cluster access | PII | Logged e-mails; no audit trail | F-15, F-04 |

Out of scope per brief: payments, WAF/IdP internals, physical, social engineering.

---

## 6. Findings register

### 6.1 Register (severity-sorted)

| ID | Title | Sev | Conf | CWE | OWASP 2021 | Location |
|---|---|---|---|---|---|---|
| F-01 | Cross-tenant ledger write + PII oracle via unvalidated `splitOverride[].userId` | **P0** | CONFIRMED | CWE-639, CWE-285, CWE-359 | A01 | `transaction-service.ts:269-278,504-516`; `settlement-service.ts:99-195,36-47`; `who-owes-service.ts:101`; `invite-service.ts:381-391` |
| F-02 | OIDC e-mail trusted without `email_verified`; invite binding/matching by e-mail | P1 | SUSPECTED | CWE-287, CWE-290 | A07 | `auth.config.ts` `profile()`; `auth.ts:48`; `user-service.ts:14-30`; `invite-service.ts:39-65,222-243` |
| F-03 | Retroactive split-ratio rewrite by any member; settled months not staled; overlap possible | P1 | CONFIRMED | CWE-285, CWE-841 | A01/A04 | `household-service.ts:213-275,310-333` |
| F-04 | Cross-member edit/hard-delete/proxy-create with no audit, no notification, no recovery | P1 | CONFIRMED | CWE-778, CWE-285 | A09/A01 | `household-proxy-authz.ts:56-88`; `transaction-service.ts` update/delete |
| F-05 | Former member can still mutate own household-tagged transactions | P2 | CONFIRMED | CWE-613, CWE-285 | A01 | `household-proxy-authz.ts:60` |
| F-06 | Settlement: reads outside tx, no lock/unique → concurrent double settlement | P2 | CONFIRMED (static) | CWE-362 | A04 | `settlement-service.ts:73-135` |
| F-07 | Recurring: `splitOverride` sum-only; scheduler has no per-item isolation; delete→regenerate; owner reassign | P2 | CONFIRMED | CWE-20, CWE-755 | A04 | `recurring-service.ts:141-145`, `runAllDueRecurring`, schema cascade |
| F-08 | No session revocation; 30-day sliding JWT; deleted user is auto-recreated | P2 | CONFIRMED | CWE-613 | A07 | `auth.config.ts:41`, `auth.ts:44-70` |
| F-09 | Intra-household over-disclosure (co-member account/category names, e-mails, `inviteeUserId`) | P2 | CONFIRMED | CWE-200 | A01 | `/members/:id/accounts`, `serialize.ts`, `serializeInvite` |
| F-10 | No rate limits / quotas (invite mail relay, enumeration, import CPU, entity counts) | P2 | CONFIRMED | CWE-770, CWE-307 | A04 | all routes |
| F-11 | Flat authority: any member removes any member; invitee sets all members' shares; no invite cancel | P2 | CONFIRMED | CWE-269 | A01/A04 | `membership-service`, `invite-service:118-209` |
| F-12 | Money integrity: client/server minor-unit divergence; unbounded magnitude/dates; `Number()` in charts | P2 | CONFIRMED (static) | CWE-190, CWE-1284 | A04 | `lib/schemas.ts:118-175`, 5 client converters, `sankey-layout.ts` |
| F-13 | CI/supply chain: mutable action tags, automerge→auto-publish, no SCA/secret scan/provenance, DB authz tests skipped | P2 | CONFIRMED | CWE-1357, CWE-829 | A06/A08 | `.github/workflows/ci.yml`, `renovate.json` |
| F-14 | DB posture: subchart `bitnami/postgresql:latest`, `allowExternal: true`, TLS verify off, DDL=runtime role, no backups | P2 | CONFIRMED | CWE-1104, CWE-319 | A05/A02 | `Chart.yaml`, `postgresql-18.10.0.tgz`, `prisma.ts`, entrypoint |
| F-15 | Privacy lifecycle: no erase/export/retention; FK `Restrict` blocks user deletion; PII in logs | P2 | CONFIRMED | CWE-532, CWE-359 | A09 | `schema.prisma`, `mail/transport.ts` |
| F-16 | Service selector also matches CronJob pods | P3 | CONFIRMED | CWE-710 | A05 | `service.yaml:14-15`, `cronjob-recurring.yaml:20` |
| F-17 | Web hardening depth: no Origin check on route handlers; CSP = `frame-ancestors` only; deprecated `middleware.ts` | P3 | CONFIRMED | CWE-352, CWE-1021 | A05 | `next.config.ts`, `middleware.ts` |
| F-18 | CSV import: non-atomic confirm, no idempotency, title-based transfer pairing | P3 | CONFIRMED | CWE-841 | A04 | `import-service.ts`, `csv-import.ts` |
| F-19 | Sanitizer is a deny-list; error pass-through; raw `console.error`; cuids in descriptions | P3 | CONFIRMED / SUSPECTED (Prisma messages) | CWE-20, CWE-209 | A03/A09 | `sanitize.ts`, `errors.ts`, `settlement-service.ts:177,194` |
| F-20 | Repo/secret hygiene: untracked `excel-data.txt` not ignored; DB password via Helm values; entrypoint `printf` | P3 | CONFIRMED | CWE-200 | A05 | `.gitignore`, `.dockerignore`, `docker-entrypoint.sh` |
| F-21 | `trustHost: true`/`AUTH_TRUST_HOST=true` unconditional; no `.well-known` pinning of issuer metadata | P3 | SUSPECTED | CWE-346 | A05 | `auth.config.ts:51`, `deployment.yaml` |

### 6.2 Detail — F-01 (P0)

**Title:** Cross-tenant ledger write and identity oracle through unvalidated `splitOverride[].userId`
**Confidence:** CONFIRMED (static; not executed) · **CWE-639 / CWE-285 / CWE-359 · OWASP A01**
**Preconditions:** attacker has any valid session and is an active member of **any** household (they can create their own — `POST /api/v1/households` needs no approval). Victim has ≥1 non-archived account and a known e-mail. No victim interaction.

**Attack path**
1. `POST /api/v1/households` → attacker creates household H (EUR).
2. `POST /api/v1/households/H/invites {email: victim@…}` → response includes `inviteeUserId` (`serializeInvite`, `invite-service.ts:386`) when the victim already has an account (`createInvite` looks the user up by case-insensitive e-mail, `:222-224`). **This yields the victim's internal user id.** (Alternative sources: `Pay <id>` descriptions, any prior shared household.)
3. `POST /api/v1/transactions {type:"expense", amountMinor:"500000", householdId:H, accountId:A, categoryId:C, splitOverride:[{userId:attacker,shareBps:0},{userId:VICTIM,shareBps:10000}]}`. Zod accepts any strings (`schemas.ts:124`); `createTransaction` only calls `assertSharesSumToTotal` (`transaction-service.ts:269-278`) — **no check that the ids are active members of H**. Stored as `splitOverride` JSON.
4. `GET /api/v1/households/H/dashboard/who-owes-whom` → `getWhoOwesWhom` builds `memberLabels` for every id in the obligations through `householdMemberLabel(user)` (display name, else **e-mail**) (`who-owes-service.ts:101-103`). **Disclosure of victim's name/e-mail by id**, no write needed.
5. `POST /api/v1/households/H/settlements {yearMonth}` → `settleHouseholdMonth` collects `affectedUserIds` from obligations (`settlement-service.ts:99-107`), picks each user's default/oldest account (`:17-34`), and inside one DB transaction creates a `SettlementTransfer` and **two `Transaction` rows with `userId` = victim / attacker** (`:153-195`), `createdViaProxy:true`, plus a "Settlement outflow" category in the victim's category list (`ensureSettlementCategory`).
6. Victim's balance, cashflow, trends and net worth now include a €5,000 debit they did not create; description `Pay <attackerId>`.

**Redacted proof (request shape):**
```http
POST /api/v1/transactions   Cookie: <attacker session>
{"type":"expense","title":"x","amountMinor":"500000","currency":"EUR",
 "accountId":"<attacker acct>","categoryId":"<attacker cat>","effectiveAt":"2026-12-01T10:00:00Z",
 "householdId":"<attacker H>","splitOverride":[{"userId":"<attacker>","shareBps":0},{"userId":"<VICTIM_ID>","shareBps":10000}]}
```
Expected today: 201. Expected after fix: 400 `validation_error: split share user is not an active household member`.

**Oracles:** error text `User <id> has no usable account for settlement` (`settlement-service.ts:28-31`, <200 chars so passed through by `jsonError`) distinguishes "exists but no account" from "does not exist" (silent).

**Impact:** integrity of any user's balances and household bookkeeping (financial data), plus PII (name/e-mail) disclosure by internal id. **Blast radius:** every user with an account; no authentication barrier beyond sign-up. Victim can delete the planted rows (owner path) but must notice; if they notice only after a settlement they hold voided/stale chains.

**Same root cause, other paths:** `updateTransaction` (`:504-516`); recurring create/patch (`assertShareBpsTotal`, F-07) → scheduler later materializes override-bearing transactions; `createSplitRatioVersion` and `acceptInviteCore` accept client share lists (member set is validated there — verified `expected` set check at `invite-service.ts:141` — positive, but not DB-enforced).

**Retrospective check (Postgres; schema = the app role's schema; table names = Prisma model names):**
```sql
-- 1. overrides naming a non-member of the transaction's household
SELECT t.id, t."userId" AS owner, t."householdId", e->>'userId' AS named_user, t."createdAt"
FROM "Transaction" t
CROSS JOIN LATERAL jsonb_array_elements(t."splitOverride") e
LEFT JOIN "HouseholdMembership" m
  ON m."householdId" = t."householdId" AND m."userId" = e->>'userId'
WHERE t."splitOverride" IS NOT NULL AND jsonb_typeof(t."splitOverride") = 'array'
  AND m."userId" IS NULL;

-- 2. settlement transactions in the ledger of someone with no membership row in that household
SELECT t.id, t."userId", t."householdId", t."settlementId", t."createdByUserId", t."createdAt"
FROM "Transaction" t
LEFT JOIN "HouseholdMembership" m ON m."householdId" = t."householdId" AND m."userId" = t."userId"
WHERE t.type = 'settlement' AND m."userId" IS NULL;

-- 3. transfers naming non-members
SELECT st.*, s."householdId" FROM "SettlementTransfer" st
JOIN "Settlement" s ON s.id = st."settlementId"
WHERE NOT EXISTS (SELECT 1 FROM "HouseholdMembership" m WHERE m."householdId"=s."householdId" AND m."userId"=st."fromUserId")
   OR NOT EXISTS (SELECT 1 FROM "HouseholdMembership" m WHERE m."householdId"=s."householdId" AND m."userId"=st."toUserId");

-- 4. recurring definitions with the same defect
SELECT d.id, d."householdId", e->>'userId'
FROM "RecurringDefinition" d
CROSS JOIN LATERAL jsonb_array_elements(d."splitOverride") e
LEFT JOIN "HouseholdMembership" m ON m."householdId"=d."householdId" AND m."userId"=e->>'userId'
WHERE d."splitOverride" IS NOT NULL AND jsonb_typeof(d."splitOverride")='array' AND m."userId" IS NULL;
```
Also grep app logs for `POST /api/v1/households/*/settlements` by users whose household has a single member, and for `has no usable account for settlement` (failed probes = attempted oracle use). Any row from queries 1–3 where the household has no genuine reason to include that user = exploitation or bug.

### 6.3 Detail — F-02 (P1, SUSPECTED)

`profile()` maps `email`/`name`/`picture` without reading `email_verified`; `upsertUserOnLogin` writes `email` on **every** JWT callback (`user-service.ts:25-27`). `User.email` is not unique. `createInvite` binds `inviteeUserId` to the **first** user with a matching e-mail; `GET /invites/pending` and accept match by `inviteeUserId` **or** e-mail (`invite-service.ts:39-65`).
**Path:** attacker obtains an IdP identity whose `email` claim equals the victim's (IdP permits unverified self-registration or e-mail change) → signs in → `GET /api/v1/invites/pending` lists invites for that e-mail with household name and suggested shares → `POST /invites/:id/accept` with shares → full read/write of that household (F-04). No token needed (the token link is only one of two routes).
**Precondition:** IdP does not guarantee verified, unique e-mail. **Unknown → Open Question Q1.**
**Retro:** `SELECT lower(email), count(*), array_agg("oidcSubject") FROM "User" WHERE email IS NOT NULL GROUP BY 1 HAVING count(*)>1;` and `SELECT i.id,i."inviteeEmail",u.email,u."oidcSubject",i."updatedAt" FROM "HouseholdInvite" i JOIN "User" u ON u.id=i."inviteeUserId" WHERE i.status='accepted' AND lower(u.email)<>lower(i."inviteeEmail");` (the latter shows e-mail change between invite and accept). Also audit IdP logs for e-mail attribute changes.

### 6.4 Detail — F-03 (P1)

`createSplitRatioVersion` (`household-service.ts:213-275`): any active member; `from = effectiveFrom ?? now` (client-supplied, no lower bound); `updateMany({householdId, effectiveTo:null}) → effectiveTo = from`; new version `[from, ∞)`.
If `from` is earlier than the current version's `effectiveFrom`, the old version gets `effectiveTo < effectiveFrom` and is never matched by `getEffectiveShares` (`effectiveFrom ≤ at AND (effectiveTo IS NULL OR effectiveTo > at)`), so the new ratio replaces **all** history from `from`. Settled months keep status `active`; no `markSettlementsStale` call here (it is called from `updateTransaction`), so the UI shows a valid settlement whose live obligations no longer match its stored `SettlementTransfer`s; a later re-settle voids and re-posts different amounts into every member's ledger. `ensureSplitCoversDate` (read path) additionally **mutates** the earliest version's `effectiveFrom` (`:310-333`).
**Impact:** a member can shift any amount of past household cost onto another member; no actor/time evidence beyond `createdByUserId` on the version.
**Retro:**
```sql
SELECT v.id, v."householdId", v."effectiveFrom", v."effectiveTo", v."createdByUserId", v."createdAt"
FROM "SplitRatioVersion" v
WHERE v."effectiveTo" IS NOT NULL AND v."effectiveTo" < v."effectiveFrom"              -- inverted
   OR v."effectiveFrom" < v."createdAt" - interval '1 day';                              -- backdated at creation
SELECT a.id, b.id FROM "SplitRatioVersion" a JOIN "SplitRatioVersion" b
  ON a."householdId"=b."householdId" AND a.id<b.id
 AND tstzrange(a."effectiveFrom", COALESCE(a."effectiveTo",'infinity')) && tstzrange(b."effectiveFrom", COALESCE(b."effectiveTo",'infinity'));
-- active settlements whose month precedes a later-created version that starts in/before it
SELECT s.id, s."householdId", s."yearMonth", v.id AS version, v."createdAt"
FROM "Settlement" s JOIN "SplitRatioVersion" v ON v."householdId"=s."householdId"
WHERE s.status='active' AND v."createdAt" > s."createdAt"
  AND v."effectiveFrom" < (to_date(s."yearMonth"||'-01','YYYY-MM-DD') + interval '1 month');
```

### 6.5 Detail — F-04 (P1)

`canSharedListMutateTransaction` lets any active co-member mutate **any** household-tagged transaction (all types, including `income`/`settlement`), and any member mutate untagged proxy-created rows (`household-proxy-authz.ts:56-88`). `updateTransaction` overwrites `updatedByUserId` (single field, no history); `deleteTransaction` is a physical `DELETE` (cascades `RecurringOccurrence`); proxy create writes into another user's ledger with no notification (spec 007 FR-015 chose no notification). There is no audit table and no application log of mutations.
**Impact:** undetectable, unrecoverable tampering by a co-member; violates Constitution principle III (recoverability/auditability). **Retro:** not reconstructible from the DB — only `updatedByUserId ≠ userId` rows show *that* someone else last edited: `SELECT id,"userId","updatedByUserId","updatedAt" FROM "Transaction" WHERE "updatedByUserId"<>"userId" AND "createdViaProxy"=false;`. Deleted rows are unrecoverable except from backups (F-14: none configured by default).

### 6.6 Detail — P2 findings

| ID | Evidence | Attack path / failure | Impact | Retro check |
|---|---|---|---|---|
| F-05 | `canSharedListMutateTransaction`: `if (actorUserId === tx.userId) return true;` — runs before any membership check (`household-proxy-authz.ts:60`) | Member leaves; later `PATCH /transactions/:id` amount/date or `DELETE` on a household-tagged row → `markSettlementsStale` for the other members' month | Post-exit manipulation of shared totals | `SELECT t.id FROM "Transaction" t JOIN "HouseholdMembership" m ON m."householdId"=t."householdId" AND m."userId"=t."userId" WHERE m.status='left' AND t."updatedAt" > m."leftAt";` |
| F-06 | `settleHouseholdMonth` reads household txs before `$transaction`; `Settlement` has only a non-unique index (`schema.prisma:268-269`) | Two concurrent `POST /settlements` → both create `active` settlement and both post per-user transactions; or a tx edited between read and write is settled stale | Double ledger entries | `SELECT "householdId","yearMonth",count(*) FROM "Settlement" WHERE status='active' GROUP BY 1,2 HAVING count(*)>1;` and transfers lacking voided duplicates |
| F-07 | `assertShareBpsTotal` sum only (`recurring-service.ts:141-145`); `runAllDueRecurring` no per-definition try/catch; `RecurringOccurrence.transaction` `onDelete: Cascade` (spec 020 accepted); `patchRecurringDefinition` permits `ownerUserId` reassign among co-members | (a) negative/unknown-user shares → every generated tx poisons who-owes/settle for the household; (b) one failing definition aborts the whole nightly run for **all** tenants (availability, cross-tenant); (c) deleting a generated tx re-materializes it next run | Cross-tenant availability of the scheduler; recurring regeneration surprises | negative shares: `SELECT d.id FROM "RecurringDefinition" d, jsonb_array_elements(d."splitOverride") e WHERE (e->>'shareBps')::int<0;` scheduler failures: log pattern `run-all` 500 |
| F-08 | `session.strategy: "jwt"` (`auth.config.ts:41`), default Auth.js maxAge 30d sliding; JWT callback upserts the user on every call (`auth.ts:44-70`) | Admin deletes a user or IdP disables them → cookie still valid, user row re-created from token; sign-out only clears the cookie | No deprovisioning; stolen cookie lives 30 d | IdP sign-in logs vs app activity after offboarding |
| F-09 | `/members/:id/accounts|categories` return all non-archived names of a co-member; `serializeTransaction` with attribution exposes owner/recordedBy/lastUpdatedBy **e-mails**; roster exposes e-mails; `serializeInvite` returns `inviteeUserId` | Account names often contain IBAN fragments/bank names; ids feed F-01 | Over-disclosure inside household; id harvesting | n/a (read-only) |
| F-10 | No limiter anywhere; invite creation sends mail and returns existence-correlated fields; unbounded households/accounts/transactions per user; import CPU (≤5000 rows, `BigInt` parse of arbitrarily long digit strings, `MoneyMinorSchema` unbounded) | Mail-relay to arbitrary addresses (SMTP unset in chart → log only); enumeration of registered e-mails via `inviteeUserId`≠null; DB growth/DoS | Availability, reputation, enumeration | mail provider logs; `SELECT "inviterUserId",count(*) FROM "HouseholdInvite" GROUP BY 1 ORDER BY 2 DESC;` |
| F-11 | `removeHouseholdMember` flat; accept applies invitee-supplied `shares` for **all** members; `cancelled` status exists but no route | Hostile member settles then expels the others; invitee dictates ratio for existing members' future spend | Governance, not confidentiality | `SELECT "householdId","userId","leftAt" FROM "HouseholdMembership" WHERE status='left';` correlate with remover (not stored) |
| F-12 | Server `currency-service` knows 0/2/3-digit currencies; 5 divergent client `majorToMinorString` (only `AddTransactionDialog` currency-aware); amounts accepted up to arbitrary digits (`schemas.ts:118-175` bare `z.string()`); `effectiveAt` unbounded (year 0–275760); `Number()` in `sankey-layout.ts` | JPY/KWD entries off by ×10/×100 on some forms; 9e18 values overflow `BigInt` column at settlement write → HTTP 500 for that household; far-future/past dates hide rows from month views yet count in balances | Silent bookkeeping errors; per-household DoS | `SELECT id FROM "Transaction" WHERE abs("amountMinor")>10^13 OR "effectiveAt" NOT BETWEEN '2000-01-01' AND now()+interval '5 years';` |
| F-13 | `ci.yml`: actions on version tags (`@v7`, `@v6`…), not SHAs; `permissions: contents: read` (good) but publish job elevates; `pnpm test:unit` + 7 named tests only — DB-backed `tests/integration/*` are `skipIf(!DATABASE_URL)` and no `services: postgres`; no `pnpm audit`/OSV/gitleaks/CodeQL/Trivy; no provenance/SBOM/signing; Renovate automerges all minor/patch in one grouped PR with `minimumReleaseAge: null` (cooldown explicitly disabled, `renovate.json:16`) and every merge to `main` publishes to ghcr.io (spec 021); `osvVulnerabilityAlerts: true` is on (positive, alerts only) | Compromised/malicious minor release → merged → published → deployed by pull | Supply-chain RCE in prod pipeline; authz regressions (F-01-class) ship green | n/a — check GHCR digests vs build logs |
| F-14 | Subchart `bitnami/postgresql` default `image.tag: latest` (unpacked `postgresql-18.10.0.tgz` values; chart `values.yaml` does not override); `primary.networkPolicy.allowExternal: true`; `tls.enabled: false`; `prisma.ts` `rejectUnauthorized:false` unless `verify-*`; runtime role runs `CREATE SCHEMA` + `migrate deploy` on every start; app NetworkPolicy opt-in/off by default; single replica; backups not wired | Pod reschedule can pull a new major → data-dir incompatibility; any pod can reach 5432; credentials/data cleartext in cluster; runtime SQLi (none known) would have DDL rights | Availability/confidentiality of the whole DB | `kubectl get netpol`, `kubectl get sts -o yaml | grep image:`, `SELECT rolsuper,rolcreatedb FROM pg_roles WHERE rolname=current_user;` |
| F-15 | No user delete/export/retention; `Transaction.createdBy/updatedBy` and others `onDelete: Restrict` → deleting a user who proxy-created rows fails; `mail/transport.ts` logs recipient + subject when SMTP unset; `console.error(err)` on 500 | GDPR Art.15/17 requests cannot be served; PII in logs | Compliance (**UNKNOWN regime** — Q3) | grep logs for `[mail]` |

### 6.7 P3 summary (evidence one-liners)

* **F-16** `service.yaml:14-15` selects `tracker.selectorLabels`; `cronjob-recurring.yaml:20` stamps the same labels on the job pod → during the daily run the Service may route to a pod that serves nothing (readiness-less) → intermittent 5xx. Fix: add `app.kubernetes.io/component: web` to deployment/selector.
* **F-17** Route handlers have no Origin/Content-Type enforcement (Next only checks Origin for Server Actions); mitigated by `SameSite=Lax` session cookie and JSON bodies, but any same-site sibling becomes CSRF-capable. CSP is only `frame-ancestors 'none'` (no `script-src`); React escaping is the sole XSS control. `middleware.ts` is the deprecated name for `proxy.ts` in Next 16 (still functional).
* **F-18** `confirmCsvImport` is per-row, non-atomic; a later `SanitizeError` after accounts were auto-created leaves partial state; re-importing the same file duplicates; transfer pairing key `title|date|abs amount` can pair unrelated rows.
* **F-19** `sanitizeText` deny-list (`SCRIPT_PATTERN`) rejects legit text (`on\w+\s*=`) and gives false assurance (no output encoding reliance needed because React escapes; **no stored-XSS sink found**). `jsonError` forwards service messages <200 chars. `settlement-service.ts:177,194` writes internal cuids into user-visible descriptions.
* **F-20** `excel-data.txt` is untracked (`git status ??`), absent from `.gitignore`/`.dockerignore`; `COPY . .` in the build stage puts it in the build context/layer cache (not copied to the runner stage) and it is one `git add -A` from a public commit. DB password supplied as Helm value ends up in the release Secret and shell history. Entrypoint builds SQL with `printf '…"%s"…'` from an env var (operator-controlled).
* **F-21** `trustHost: true` always; effective origin is pinned by `AUTH_URL` in the chart (`validateAuth` requires https), which neutralizes host-header poisoning in the supported deployment; unsupported deployments without `AUTH_URL` would trust `Host`.

---

## 7. Checklist results (A–I, reconstructed by topic)

Legend: PRESENT / WEAK / MISSING / N-A (reason).

| | Control | Status | Evidence |
|---|---|---|---|
| **A. Authentication & session** | OIDC only, no password store | PRESENT | `auth.config.ts` |
| | PKCE/state/nonce handled | PRESENT (Auth.js default) | `@auth/core@0.41.3` |
| | `email_verified` enforced | **MISSING** | F-02 |
| | Session revocation / short TTL | **MISSING** | F-08 |
| | Cookie flags (HttpOnly, Secure in prod, SameSite=Lax) | PRESENT (defaults) | Auth.js |
| | Open-redirect on `callbackUrl` | PRESENT | `safe-redirect.ts` |
| | MFA / lockout | N-A: delegated to IdP |
| **B. Authorization / isolation** | Gate on every handler | PRESENT | §3.1 |
| | Object-level checks on path IDs | PRESENT | §4 |
| | Object-level checks on **body** IDs | **MISSING** | F-01, F-07 |
| | DB-level tenancy backstop (RLS / composite FK) | **MISSING** | §4 |
| | Role model within household | WEAK (flat) | F-11 |
| | Function-level authz for scheduler | PRESENT | `scheduler-auth.ts` |
| **C. Input validation & injection** | Zod at boundary | WEAK (bare strings for money, ids, shares) | `schemas.ts` |
| | SQL injection | PRESENT (1 `$queryRaw` in `category-service`, tagged-template parameters) | |
| | XSS | PRESENT (React escaping; deny-list sanitizer additional) | F-19 |
| | Mail header injection | PRESENT (nodemailer 10.0.9 replaces CR/LF in header values; `to` e-mail validated) | `dist/cjs/mime-node` |
| | HTML mail injection | WEAK (`link` interpolated raw into HTML; base URL operator-controlled) | `buildInviteEmailHtml` |
| | File upload (CSV) | PRESENT (2 MB, 5000 rows, type checks) | `csv-import.ts` |
| | SSRF | N-A: no outbound fetch of user-controlled URLs (only OIDC discovery to configured issuer) |
| **D. Money & data integrity** | BigInt minor units server-side | PRESENT | `domain/money.ts` |
| | Remainder allocation deterministic, sums verified | PRESENT | `allocateByShareBps` |
| | Bounds on magnitude/date | **MISSING** | F-12 |
| | Currency-digit consistency client↔server | WEAK | F-12 |
| | Idempotency (recurring) | PRESENT (`@@unique` + P2002 catch) | schema |
| | Idempotency (settlement, import) | MISSING | F-06, F-18 |
| | Concurrency control | WEAK | F-06 |
| **E. Business logic / abuse** | Settlement integrity | WEAK | F-01, F-03, F-06 |
| | Recurring poison-pill isolation | MISSING | F-07 |
| | Rate limits / quotas | **MISSING** | F-10 |
| | Invite lifecycle (expiry, hashed token, single use) | PRESENT (hash stored; expiry; status) · cancel MISSING | |
| **F. Data protection & privacy** | Encryption in transit in-cluster | WEAK | F-14 |
| | At rest | N-A: platform storage class; not assessable from repo |
| | PII minimization in API | WEAK | F-09 |
| | Logging w/o secrets | PRESENT (no secret logging found) · PII logged WEAK | F-15 |
| | Erasure/export/retention | **MISSING** (regime UNKNOWN) | F-15 |
| | Audit trail of financial mutations | **MISSING** | F-04 |
| **G. API & web hardening** | Security headers | PRESENT (XFO, nosniff, Referrer-Policy, HSTS prod) · CSP WEAK | `next.config.ts` |
| | CORS | PRESENT (none configured → same-origin only) | |
| | CSRF | WEAK (SameSite only) | F-17 |
| | Error handling | WEAK (message pass-through, raw logs) | F-19 |
| | Cache safety for authenticated JSON | PRESENT (route handlers uncached by default in Next 16) | docs `15-route-handlers` |
| **H. Platform / K8s / container** | Non-root, read-only FS, drop caps, seccomp | PRESENT | `_helpers.tpl:165-182` (used by Deployment and CronJob) |
| | Secrets from K8s Secrets, schema-validated | PRESENT | `values.schema.json`, `secret*.yaml` |
| | NetworkPolicy | WEAK (opt-in) | F-14 |
| | Service/pod selector hygiene | WEAK | F-16 |
| | DB image pinning, DB TLS, role separation, backups | **MISSING** | F-14 |
| | Ingress exposure of `/api/internal` | PRESENT (404 when host equals public host in prod) | `scheduler-auth.ts` |
| **I. Supply chain & CI** | Lockfile frozen installs | PRESENT | `ci.yml` |
| | `pnpm` build-script allow-list | PRESENT | `pnpm-workspace.yaml` |
| | Action SHA pinning | MISSING | F-13 |
| | SCA/SAST/secret scan | **MISSING** | F-13 |
| | Release provenance/SBOM/sign | MISSING | F-13 |
| | Dependency update policy | WEAK (grouped automerge + auto-publish, cooldown disabled; OSV alerts on) | `renovate.json` |
| | Known-vulnerable dependency check | **NOT PERFORMED** | §2 |

---

## 8. Positive observations

* Default-deny at both layers for `/api/v1` (matcher + per-handler guard); handlers never trust `session.user.id` from the token — `requireUser` re-resolves the DB user by `oidcSubject`.
* Strict `status: "active"` membership checks; account/category ownership is checked against the **row owner**, not the actor (so proxy flows cannot cross tenants through those references).
* BigInt arithmetic, deterministic remainder allocation, `assertSharesSumToTotal` non-negativity; recurring idempotency by unique key; settlement voids rather than deletes prior settlements.
* Scheduler endpoint: fails closed (503 without secret), hash-then-`timingSafeEqual`, hides itself on the public host.
* Invite tokens stored hashed; expiry and status machine.
* `safeCallbackUrl` for sign-in redirects; Next 16 body-buffer cap (10 MB) applies to the matcher paths.
* Container: multi-stage, non-root, runner stage excludes source and local files; chart enforces https `appBaseUrl`, generates 64-char scheduler secret, restrictive pod security context; `.npmrc`/pnpm build-script allow-list.
* Existing integration-test style (cross-user matrices) makes regression tests cheap.

---

## 9. Open questions and assumptions

| # | Blocking question (answer → changes rating/fix) | Assumption used meanwhile |
|---|---|---|
| Q1 | Which OIDC provider? Can users self-register, change e-mail, or log in with an unverified e-mail? | **Worst case**: unverified e-mail possible (F-02 stays P1). |
| Q2 | Deployment: ingress/WAF rate limits, replica count, is the app NetworkPolicy enabled, managed or bundled Postgres, backup/restore tested? | Bundled Postgres, single replica, no ingress rate limits, no backups. |
| Q3 | Compliance regime: EU/UK data subjects (GDPR) or other? Retention requirements? | Treat as GDPR-applicable → F-15 stands at P2. |
| Q4 | Product intent: is "any member can edit/delete others' household transactions, rewrite past split ratios, and remove any member" intended (spec 007 says yes for expenses)? Should past/settled months be immutable? | Intent applies to *expenses of the current period*; F-03/F-04 treated as flaws for settled history. |
| Q5 | Is the ghcr image deployed automatically (GitOps image updater) after each merge to `main`? | Yes — F-13 severity as stated. |

Additionally unknown to me: whether the F-01 chain was ever exercised (run the §6.2 retro queries first); real user count; whether `excel-data.txt` content is real personal data (not opened, per rules).
