# Implementation Plan: Household Navigation

**Branch**: `012-household-nav` | **Date**: 2026-08-16 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/012-household-nav/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Make **Households** in the main nav open the user’s **primary household dashboard** (last used, remembered across visits; stable id fallback). Move members/splits/invites/leave/create off that landing onto a **dedicated settings** page. Compact household **switcher** only when the user has more than one membership (includes current, marked selected). Incoming invites stay on the empty state and as a **dashboard notice**; settings keep **outgoing** invites only. After create or accept-invite, go to that household’s dashboard. After **leave** (self-exit), go to `/households` so the resolver opens a remaining dashboard or the empty state. After **remove** of another member, stay on that household’s settings. No change to split, settle, or cashflow math.

## Technical Context

**Language/Version**: TypeScript 5.x / Node.js 22 LTS (existing app)

**Primary Dependencies**: Next.js 15 App Router, React 19, Tailwind, existing Auth.js session, Prisma, Zod, Vitest; no new packages

**Storage**: PostgreSQL via Prisma — add nullable `User.lastUsedHouseholdId` (FK to `Household`, `onDelete: SetNull`). No new money fields.

**Testing**: Vitest unit for `resolvePrimaryHousehold` (last-used vs fallback vs empty); source-layout tests that Households nav still points at `/households`, dashboard does not mount `HouseholdPanel`, settings does; leave (self-exit) navigates to `/households` and remove-other does not; integration for last-used persist, ignore stale last-used after leave, create/accept set last-used, non-member 404 on dashboard/settings; existing household/split/settle tests stay green. E2E mobile-nav: Households still reachable (landing may redirect).

**Target Platform**: Web application (browser); same deployment as Tracker

**Project Type**: Web application (Next.js full-stack at repo root)

**Performance Goals**: Households click resolves and redirects (or empty state) in one server round trip; switcher uses the membership list already loaded for the page (no extra client poll required)

**Constraints**: Integer minor units unchanged; OIDC session; household member gate on dashboard/settings/settle; UTC `YYYY-MM` via `?month=` preserved when switching households; do not alter split, invite accept math, or settlement posting

**Scale/Scope**: Nav landing + settings page + last-used preference + switcher + incoming-invite notice. Reuse `HouseholdPanel` / `PendingInvites` by relocating them. One Prisma field. No new public money APIs.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — Dashboard, settings, settle, and switcher lists require signed-in **active** membership (`getHouseholdForMember` / existing findFirst). Last-used is per-user on `User`; other members cannot read or write it. Stale last-used is ignored at resolve time. Non-member URLs fail closed (`notFound`). Sign-out leaves preference on the account, not in a shared cookie (SR-002).
- **II. Mathematical Correctness**: PASS — No new money amounts or aggregations. Split, settle, cashflow, and trends stay on existing services.
- **III. Expense Data Integrity**: PASS — Create household and accept-invite still use existing services; this feature only records last-used and redirects. Leave/remove math unchanged. After the user leaves, the UI opens `/households` (resolver ignores stale last-used). After they remove another member, they stay on settings. Third-party remove fails closed on the next request.
- **IV. Verified Behavior**: PASS — Unit tests for resolve/fallback; integration for persist, leave fallback, create/accept last-used, non-member deny; layout tests for nav + dashboard vs settings composition; existing split/settle/cashflow suites remain green (SC-006).
- **V. Simplicity**: PASS — One nullable FK on `User`; `/households` server-resolves and redirects instead of a dynamic nav href or a new last-used HTTP API. Switcher is links on the dashboard page. No third create-only page.

Post-design re-check: still PASS — see [research.md](./research.md), [data-model.md](./data-model.md), [contracts/household-nav-ui.md](./contracts/household-nav-ui.md), [quickstart.md](./quickstart.md).

## Project Structure

### Documentation (this feature)

```text
specs/012-household-nav/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── household-nav-ui.md
└── tasks.md
```

### Source Code (repository root)

```text
prisma/schema.prisma                 # User.lastUsedHouseholdId

src/lib/
└── household-nav.ts                 # NEW: resolvePrimaryHousehold (pure)

src/server/services/
├── household-service.ts             # createHousehold sets last-used; optional touchLastUsedHousehold
└── invite-service.ts                # acceptInvite / acceptInviteByToken set last-used

src/components/
├── primary-nav.ts                   # Households href stays /households
├── HouseholdPanel.tsx               # Move to settings (single household); create form stays
├── PendingInvites.tsx               # Empty state + dashboard notice; not on settings
├── HouseholdSwitcher.tsx            # NEW: compact control when memberships.length > 1; includes current
└── HouseholdDashboardView.tsx       # Unchanged charts; page owns switcher/settings/invites

app/(app)/households/
├── page.tsx                         # Resolve primary → redirect dashboard, else empty state
├── [householdId]/dashboard/page.tsx # Switcher, settings link, incoming invites, touch last-used
├── [householdId]/settings/page.tsx  # NEW: members/splits/outgoing invites/create; touch last-used
└── [householdId]/settle/page.tsx    # Touch last-used; keep ?month=

app/(app)/invites/[token]/page.tsx   # After accept → /households/{id}/dashboard

tests/unit/
├── household-nav.test.ts            # resolvePrimaryHousehold
└── household-nav-layout.test.ts     # nav href, dashboard vs settings composition

tests/integration/
└── household-nav.test.ts            # last-used persist, stale ignore, create/accept, non-member
```

**Structure Decision**: Single Next.js app at repo root. **`/households` is the resolver** (redirect or empty state) so `PRIMARY_NAV_ITEMS` stays `{ label: "Households", href: "/households" }` (004). Last-used is written in RSC pages and in create/accept services — no dedicated last-used HTTP route. `HouseholdPanel` becomes the settings body for **one** household.

## Complexity Tracking

> No constitution violations requiring justification.
