# Research: Expense & Income Tracker

## 1. Application shape

**Decision**: Single Next.js (App Router) TypeScript web application with server-side Route Handlers as the API surface, PostgreSQL for persistence.

**Rationale**: One deployable unit keeps auth session handling, authorization checks, and money calculations on the server (constitution: Security First + one calculation path). Matches “web application” scope without premature service split.

**Alternatives considered**:
- Split `frontend/` + `backend/` (Nest/FastAPI): clearer boundaries, more ops/auth duplication for v1.
- SPA + separate API only: weaker default for cookie session OIDC without extra BFF work.

## 2. Language & runtime

**Decision**: TypeScript 5.x on Node.js 22 LTS.

**Rationale**: End-to-end types for API contracts and UI; strong ecosystem for OIDC and React UI.

**Alternatives considered**:
- Python/FastAPI + React: excellent Decimal support, two languages to maintain.
- Go API + React: strong correctness potential, slower UI iteration for Apple-inspired polish.

## 3. Money representation

**Decision**: Store all monetary amounts as **integer minor units** (`BIGINT`) plus ISO 4217 `currency` code. Never use IEEE-754 floats for money. Perform split/settlement math in integer arithmetic with a documented remainder rule.

**Rationale**: Constitution forbids floating-point money; minor units avoid decimal-library drift across JS/SQL if both use integers. PostgreSQL `BIGINT` is exact.

**Rounding rule** (authoritative, server-only):
1. Convert ratio shares to minor units using truncating division toward zero for each member in **stable member order** (ascending user id).
2. Assign leftover minor units (+1 each) to members in that same order until the sum of shares equals the original amount exactly.
3. UI may format for display only; it MUST NOT recompute settlement or split shares as source of truth.

**Alternatives considered**:
- `NUMERIC`/`DECIMAL` in DB + `decimal.js` in app: also valid; slightly more conversion surface.
- Dinero.js-style objects: helpful API, still backed by integer minor units (compatible later).

## 4. Authentication (OIDC-only)

**Decision**: Auth.js (NextAuth v5) with a generic OIDC provider configuration. No credentials/password provider. Session via secure HTTP-only cookies. Server components / Route Handlers resolve session and enforce authz.

**Rationale**: Spec requires OIDC-only login; Auth.js is the common Next.js pattern for OIDC with cookie sessions.

**Alternatives considered**:
- raw `openid-client` middleware: more control, more custom session code.
- Keycloak-only adapter: couples product to one IdP.

## 5. Authorization model

**Decision**: Server-side checks on every mutation/query:
- Personal resources: owner user id must match session.
- Household resources: session user must be **current accepted member**.
- Invites: inviter must be member; accept/decline only by invitee.
- Settlement / split changes: any current member (per spec).

**Rationale**: Matches SR-* requirements; keeps one authz path on the server.

## 6. Persistence

**Decision**: PostgreSQL 16 + Prisma ORM. Migrations in-repo. Use Prisma interactive `$transaction` for settlement create/re-settle, invite accept + split version update, and transaction edit/delete that marks settlement stale.

**Rationale**: Relational model fits households, historized ratios, and transactional integrity (constitution III).

**Alternatives considered**:
- SQLite: fine for demos, weaker concurrent multi-user household story.
- NoORM SQL: more boilerplate for v1.

## 7. API style

**Decision**: JSON REST Route Handlers under `/api/v1/*`, documented in OpenAPI (`contracts/openapi.yaml`). Zod schemas shared for request validation.

**Rationale**: Explicit contracts for contract tests; browser client stays thin.

## 8. Sankey visualization

**Decision**: Client-rendered Sankey using `d3-sankey` (or thin wrapper) fed by a server-computed monthly cashflow DTO (income total, expense total, leftover). Server owns totals; client only draws.

**Rationale**: Spec’s diagram is presentational; math must stay server-side (constitution II/V).

**Alternatives considered**:
- Full charting suites (@nivo/sankey): faster polish, heavier dependency.
- CSS-only fake sankey: insufficient fidelity.

## 9. UI approach (Apple-inspired)

**Decision**: React Server Components where useful + client islands for dialog/Sankey. Tailwind CSS with a small custom design token set (spacing, typography, materials) aiming for calm hierarchy—not an Apple trademark clone. Global “Add Transaction” control in the shell layout.

**Rationale**: Spec UX + web best practices (profile menu for settings, dashboard home).

## 10. Settlement algorithm

**Decision**:
1. Period month is **UTC** `YYYY-MM`. Load household transactions in that UTC month (exclude voided).
2. For each transaction, compute owed shares via effective split (override or historized default) using rounding rule (`shareBps` / 10000).
3. `net[member] = paid[member] - owed[member]`.
4. Convert nets to pairwise obligations with a greedy settle (largest creditor ↔ largest debtor) producing minimal transfer list that realizes the same nets.
5. Resolve each member's settlement account (default flag, else oldest active). If any affected member lacks an account, abort with no writes.
6. In one DB transaction: persist settlement + pairwise `SettlementTransfer` rows and mirror as personal `Transaction` rows of type `settlement` on each side (linked) on the resolved accounts.
7. Re-settle: in one DB transaction, void prior settlement transactions/transfers for that household+month, then recompute.

**Rationale**: Matches CR-004/FR-018 pairwise visibility while keeping nets zero-sum.

**Alternatives considered**:
- Full pairwise matrix without netting: more noisy ledger.
- Net-only single line per member: rejected by clarification (pairwise required).

## 11. Testing strategy

**Decision**:
- **Vitest** unit tests for split remainder, nets, pairwise obligations (exact integers).
- **Vitest** integration tests against PostgreSQL (testcontainers or docker compose) for authz and settlement transactions.
- **Playwright** smoke for OIDC mock login, add transaction dialog, dashboard leftover.
- Contract tests validate responses against OpenAPI schemas.

**Rationale**: Constitution IV requires exact money/authz verification.

## 12. Hosting / local ops

**Decision**: Docker Compose for PostgreSQL (+ optional OIDC test IdP such as Keycloak or mock). App runs via `pnpm` scripts. Env-based OIDC client config.

**Rationale**: Repeatable quickstart; no cloud lock-in in v1 plan.
