# Research: Default Categories

## Decision: Remember provisioning with `User.defaultCategoriesProvisionedAt`

**Decision**: Add nullable `DateTime? defaultCategoriesProvisionedAt` on `User`. `ensureStarterCategories(userId)`:

1. Load user; if `defaultCategoriesProvisionedAt` is set → return (no insert).
2. Else count **all** personal category rows (including soft-archived); if count is 0 → insert the 18 starters in one transaction (serialize concurrent ensures for this user, e.g. lock the user row).
3. Always set `defaultCategoriesProvisionedAt = now()` when it was null (including users who already had custom categories before this feature).

**Rationale**: Spec FR-001/FR-005 require one-time provisioning and **no re-seed** after empty-by-choice. Category count alone cannot distinguish “never set up” from “archived everything.” A user-scoped timestamp is durable across devices and survives sign-out (unlike cookies). Counting archived rows prevents treating “archived all starters” as never-provisioned.

**Alternatives considered**:
- Re-seed whenever active count is 0: violates empty-by-choice.
- Boolean `defaultsSeeded`: equivalent; timestamp is slightly more debuggable.
- “System” flag on each starter row: more complex lifecycle; FR-006 wants starters indistinguishable from user categories.

## Decision: Ensure on `listCategories` (single path), not a public seed API

**Decision**: Call `ensureStarterCategories` only at the start of `listCategories` in `category-service.ts`. RSC pages and client dialogs that need categories MUST use `listCategories` or `GET /api/v1/categories` (which calls `listCategories`). Known RSC callers today: `app/(app)/settings/categories/page.tsx`, `app/(app)/settings/recurring/page.tsx`, `app/(app)/dashboard/page.tsx`. Do **not** expose `POST /api/v1/categories/seed`. Do not seed from household co-member category listing (other user’s categories).

**Rationale**: FR-009 zero-friction; one ensure path avoids missed RSC call sites. JWT upsert runs often; seeding there couples auth refresh to writes.

**Alternatives considered**:
- Seed inside `upsertUserOnLogin` create branch only: misses existing empty users until a list path runs; harder to test.
- Middleware seed: too heavy and edge-incompatible with Prisma.

## Decision: `Category.helpText` optional string; sanitize like other free text

**Decision**: Nullable `helpText String?` on `Category`. Empty/absent means no help. Use existing sanitize helpers (`sanitizeOptionalText` / equivalent) with a modest max length (e.g. 500). Starter copy is English plain sentences meeting FR-003a intents.

**Rationale**: FR-010–013. Same trust boundary as titles/descriptions (SR-003).

**Alternatives considered**:
- Separate `CategoryHelp` table: unnecessary for one optional field.
- Markdown/HTML help: rejected — keep plain text; UI shows as text.

## Decision: Exact starter help wording lives in domain constants

**Decision**: `src/server/domain/default-categories.ts` exports the 18 `{ name, kind, helpText }` rows. Unit tests assert count, names/kinds match FR-003, and helpText strings contain required topic keywords for Subscriptions (software/SaaS/tools) and Utilities (utilities + hosting/VPS/server).

**Rationale**: Clarify session: intents in spec; exact wording finalized in planning. Constants are the single source for seed + tests.

**Alternatives considered**:
- DB seed migration for all users: cannot attach to user id; wrong ownership model.
- i18n keys: out of scope (English v1).

## Decision: PATCH category for help text, rename, and soft-archive

**Decision**: Add `PATCH /api/v1/categories/[categoryId]` for the owner to update `helpText`, `name`, and/or soft-archive (`archived: true` sets `archivedAt`). POST create accepts optional `helpText`. GET list returns active categories only (`archivedAt` null) with `helpText`. Prefer a partial unique index on `(userId, name, kind)` WHERE `archivedAt IS NULL` so concurrent ensure cannot create duplicate active starters.

**Rationale**: FR-013 (help), US2 rename, FR-014 soft-archive. Soft-archive matches existing `archivedAt` column; hard delete remains out of scope.

**Alternatives considered**:
- Help text only editable at create time: fails FR-013 for starters.
- Hard DELETE: orphans / Restrict on transactions; soft-archive is safer.
- Archive out of scope: rejected in analyze remediation (product chose in-scope).

## Decision: On-demand help UI — info control, not always-visible subtitle

**Decision**: In Categories settings and transaction category pickers, show category **name** (and kind where already shown). An explicit control (e.g. info button) reveals help text when present; rows without helpText omit the control or disable it.

**Rationale**: FR-012 / clarify A — avoid clutter; still satisfy SC-007/SC-008.

**Alternatives considered**:
- Always show help under every name: rejected in clarify.
- Settings-only help: weaker for Add Transaction “where does Cursor go?” moment; pickers should support on-demand too.

## Decision: No new Software & hosting starter names

**Decision**: Keep the 18-name catalog. Document Cursor-like spend under Subscriptions helpText and Hetzner-like under Utilities helpText.

**Rationale**: Clarify Q2 option A; stays within 10–20 categories without overlapping Entertainment.

**Alternatives considered**:
- Add “Software & hosting”: rejected by product clarification.
