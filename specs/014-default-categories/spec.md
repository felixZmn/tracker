# Feature Specification: Default Categories

**Feature Branch**: `014-default-categories`

**Created**: 2026-08-24

**Status**: Draft

**Input**: User description: "for ease of use there should be default categories that are pre-configured to use for each user. please think about 10-20 default categories that make sense and add them so that each user is directly ready to start"

## Clarifications

### Session 2026-08-24

- Q: How should category help text work? → A: Optional help text on all personal categories (starter and custom); starters include defaults; shown on demand (not always-on under every name)
- Q: Where should SaaS / self-hosting expenses (e.g. Cursor, Hetzner) go in the starter catalog? → A: No new categories — guide only via help text (Cursor-like SaaS → Subscriptions; Hetzner-like VPS/self-hosting → Utilities)
- Q: How complete must starter help text be in the spec? → A: Spec lists required intent/topics per category; exact wording may be finalized in planning
- Q: Is category archive/remove in scope for this feature? → A: Yes — soft-archive (set `archivedAt`) via owner API + Categories settings UI so starters and customs can be retired the same way

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ready to Categorize on First Use (Priority: P1)

A newly signed-in user who has never set up categories opens Add Transaction or Categories settings and already sees a useful starter set of income and expense categories. They can pick one immediately without creating categories first.

**Why this priority**: Empty category lists block the core recording flow; starter categories remove the cold-start barrier and deliver “ready to track” value on day one.

**Independent Test**: Create a brand-new user with no prior categories; open the category list / Add Transaction category picker; confirm the full default set appears and an expense/income can be saved using one of those categories.

**Acceptance Scenarios**:

1. **Given** a user who has never had any personal categories, **When** they first become eligible to use the app after sign-in, **Then** they receive the complete default category set (see catalog below) owned by that user.
2. **Given** a newly provisioned user, **When** they open Add Transaction, **Then** both income-kind and expense-kind defaults appear in the category choices appropriate to the transaction type.
3. **Given** a newly provisioned user, **When** they open Categories settings, **Then** they see the same default set and can use any of them without an extra “create category” step.

---

### User Story 2 - Defaults Behave Like Normal Personal Categories (Priority: P2)

After defaults are present, the user treats them like any other personal category: they can create additional ones, rename them, soft-archive them when unused, and manage optional help text. Defaults are not a separate locked product mode. Starter categories include helpful default help text; help appears only when the user asks for it (not as always-visible clutter in lists).

**Why this priority**: Starter data must not fight power users who want a custom taxonomy; continuity with personal category management keeps the mental model simple.

**Independent Test**: With defaults present, create a custom category, rename a default, view on-demand help text for a starter category, and soft-archive an unused default; confirm it leaves the active list/picker while other starters remain; transactions and lists follow the same rules as user-created categories.

**Acceptance Scenarios**:

1. **Given** a user who already has the default set, **When** they create a new custom category, **Then** both defaults and the custom category appear in their list.
2. **Given** a default category, **When** the user renames it, **Then** the new name is what they see thereafter (it remains their personal category).
3. **Given** a default category that is unused, **When** the user soft-archives it, **Then** it no longer appears as an active choice in lists or pickers, and other defaults remain.
4. **Given** a category with help text, **When** the user requests help for that category (e.g. an info control in settings or the picker), **Then** they see the help text; **When** they do not request it, **Then** category lists remain name-first without always-on descriptions.

---

### User Story 3 - Existing Empty Accounts Also Get Unblocked (Priority: P3)

An existing signed-in user who still has **zero** personal category rows **and** has never received the starter catalog receives the same default set the next time categories are listed, so they are not permanently stuck behind the old empty-state gate.

**Why this priority**: Improves ease of use for current accounts without overwriting anyone who already customized categories.

**Independent Test**: Take a never-provisioned user with no category rows; trigger the same provisioning path used for new users; confirm they receive the full default set once and are not duplicated on later visits.

**Acceptance Scenarios**:

1. **Given** an existing user with zero personal category rows who has never been provisioned, **When** they use the app in a way that lists categories, **Then** the default set is created for them once and provisioning is remembered.
2. **Given** a user who already has one or more personal category rows (including a partial custom set), **When** they continue using the app, **Then** defaults are **not** bulk-inserted and their existing list is left unchanged (provisioning is still marked complete).
3. **Given** a user who already received defaults, **When** they sign in again later, **Then** categories are not duplicated (same names are not re-created as extras).

---

### Edge Cases

- User already has category rows before this feature ships: no automatic insert of the full default catalog (provisioning is marked complete without bulk insert).
- User soft-archived or otherwise cleared every active category after receiving defaults: product MUST NOT silently re-seed on later visits (empty-by-choice stays empty). Optional “restore defaults” is out of scope for v1.
- Concurrent first-time sessions for the same new user: at most one complete default set ends up owned by that user (no duplicate active rows for the same starter name+kind).
- Display names may collide if a user manually creates a category matching a default name before seeding runs: seeding MUST NOT create a second **active** category with the same name and kind for that user.
- Household / proxy flows continue to use each member’s own categories; defaults are per user, not a shared household catalog.
- Settlement or other system-managed categories (if any) remain separate from this personal starter catalog.
- Recurring software tools billed monthly (e.g. a Cursor subscription used for fun) map to **Subscriptions** via help guidance, not a new starter category.
- Self-hosted infrastructure bills (e.g. Hetzner VPS) map to **Utilities** via help guidance, not a new “cloud/hosting” starter category.
- Users who want finer splits MAY create custom categories (e.g. “Homelab”); the starter set stays at 18.
- Soft-archived categories remain owned rows (they count toward “already had categories” for ensure) but MUST NOT appear in active lists or pickers.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The product MUST provision the personal starter category catalog for a user when **both** are true: (a) the user has never completed starter provisioning, and (b) the user has **zero** personal category rows (active or archived). Provisioning MUST be remembered so it does not run again later.
- **FR-002**: The starter catalog MUST include between 10 and 20 categories spanning both income and expense kinds.
- **FR-003**: The starter catalog MUST be exactly the following set (names are case-sensitive as shown; kinds are fixed):

  **Income (4)**
  1. Salary
  2. Side income
  3. Investments
  4. Other income

  **Expense (14)**
  5. Groceries
  6. Dining out
  7. Housing
  8. Utilities
  9. Transport
  10. Health
  11. Insurance
  12. Entertainment
  13. Shopping
  14. Subscriptions
  15. Travel
  16. Education
  17. Personal care
  18. Gifts & donations

  **Total: 18 categories.**

  The catalog MUST NOT add separate starter categories for software-as-a-service or cloud/VPS hosting. Placement guidance MUST live in help text.

- **FR-003a**: Each starter category’s default help text MUST cover the required intent below. Exact final wording MAY be finalized during planning as long as these intents are met:

  | Category | Kind | Required help-text intent |
  |----------|------|---------------------------|
  | Salary | income | Regular employment / payroll pay |
  | Side income | income | Freelance, gigs, secondary jobs |
  | Investments | income | Dividends, interest, investment payouts |
  | Other income | income | Catch-all for income that does not fit the above |
  | Groceries | expense | Food and household staples from stores |
  | Dining out | expense | Restaurants, cafés, takeout, delivery meals |
  | Housing | expense | Rent, mortgage, related housing payments |
  | Utilities | expense | Household utilities **and** self-hosted / cloud server or VPS bills (e.g. hosting providers) |
  | Transport | expense | Fuel, transit, rideshares, vehicle costs |
  | Health | expense | Medical, dental, pharmacy, related care |
  | Insurance | expense | Insurance premiums (health, home, auto, etc.) |
  | Entertainment | expense | Leisure, media, events (not primarily recurring SaaS tools) |
  | Shopping | expense | Goods and general retail purchases |
  | Subscriptions | expense | Recurring software and digital tools, including personal/hobby SaaS (e.g. coding assistants) |
  | Travel | expense | Trips, lodging, travel-related spend |
  | Education | expense | Tuition, courses, learning materials |
  | Personal care | expense | Haircuts, toiletries, wellness products/services |
  | Gifts & donations | expense | Gifts to others and charitable donations |

- **FR-004**: Starter categories MUST be owned by the individual user (same ownership model as manually created personal categories).
- **FR-005**: If the user already has any personal category row (active or archived), or has already completed starter provisioning, the product MUST NOT bulk-insert the starter catalog. After provisioning completes once, later empty active lists (including soft-archive-all) MUST NOT re-seed.
- **FR-006**: After provisioning, starter categories MUST be indistinguishable in behavior from user-created categories for listing, picking in Add Transaction, recurring definitions, import name matching, rename, soft-archive, and help-text management.
- **FR-007**: Provisioning MUST be idempotent under retries and concurrent sign-ins (no duplicate **active** starter rows for the same user + name + kind).
- **FR-008**: Users MUST still be able to create additional categories beyond the starter set.
- **FR-009**: The product MUST NOT require the user to confirm or opt into the starter set before it appears (zero-friction readiness).
- **FR-010**: Every personal category (starter and custom) MUST support an optional short help text that describes when to use that category.
- **FR-011**: Starter categories MUST be provisioned with non-empty default help text that satisfies FR-003a intents in plain language.
- **FR-012**: Help text MUST be shown only on demand (user request); category lists and pickers MUST remain usable by name alone without always displaying descriptions.
- **FR-013**: Custom categories MAY be created with empty help text; users MUST be able to add, edit, or clear help text later under category management (subject to the same text trust-boundary rules as other free-text fields), including help text that originated from the starter catalog.
- **FR-014**: Users MUST be able to soft-archive a personal category they own (starter or custom). Soft-archived categories MUST leave active lists and pickers; hard delete is out of scope for v1.

### Security Requirements *(mandatory when feature touches auth, sessions, or expense data)*

- **SR-001**: System MUST create starter categories only for the authenticated user being provisioned—never for another user id.
- **SR-002**: System MUST continue to deny one user from reading or modifying another user’s personal categories (including starter ones, their help text, rename, and archive).
- **SR-003**: Category names and help text in the starter catalog MUST pass the same trust-boundary text rules as manually created category fields.

### Key Entities

- **Category**: Personal classification for income or expense; owned by one user; has a display name, a kind (income or expense), optional short help text, and optional soft-archive timestamp.
- **Starter catalog**: Fixed list of category name+kind+help-text triples inserted only by ensure when FR-001 conditions hold.
- **User**: Account that owns personal categories; has a remembered “starter provisioning completed” marker so ensure does not re-run after the first completion.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of newly signed-in test users with no prior categories see all 18 starter categories before they create any category manually.
- **SC-002**: A new user can complete Add Transaction for an expense using a starter category on the first attempt without visiting a “create category” step first.
- **SC-003**: Users who already have at least one personal category keep an unchanged category count when the feature rolls out (no unexpected inserts in acceptance checks).
- **SC-004**: Re-opening the app or repeating sign-in does not increase starter category count for a user who already received the catalog (duplicate rate = 0 in tests).
- **SC-005**: Unauthorized access checks still pass: user A cannot list, rename, archive, or mutate help text on user B’s starter or custom categories.
- **SC-006**: At least 4 income and 10 expense starter categories are present so income and expense recording both have meaningful choices out of the box.
- **SC-007**: For every starter category, a new user can reveal help text on demand and understand typical use without leaving the category picker or settings context.
- **SC-008**: In acceptance review, a tester looking for where to put a personal SaaS subscription and a VPS/hosting bill finds guidance under Subscriptions and Utilities help text respectively, without needing new starter category names.

## Assumptions

- English display names are acceptable for v1; localization of the starter catalog is out of scope.
- “Ready to start” means categories only; default accounts, currency lock, and household setup remain unchanged by this feature.
- Starter provisioning follows FR-001 / FR-005 (never-provisioned **and** zero category rows). Optional explicit “restore defaults” is out of scope for v1.
- Soft-archive is the supported way to retire a category in this feature; hard delete of category rows is out of scope.
- Transfer and settlement special cases (if any) are unchanged; this feature does not add a “Transfer” starter category unless already required elsewhere.
- Import and recurring flows benefit automatically because they use the user’s personal category list.
- Exact starter help-text wording is a planning/copy detail; acceptance is against FR-003a intents, not a fixed marketing string in this spec.
