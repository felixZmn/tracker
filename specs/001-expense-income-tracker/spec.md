# Feature Specification: Expense & Income Tracker

**Feature Branch**: `001-expense-income-tracker`

**Created**: 2026-08-08

**Status**: Draft

**Input**: User description: "Web app to track expenses and incomes. Login only via OIDC. Apple-inspired UI. After login, dashboard with Sankey (incomes → cashflow → expenses + leftover/minus). Globally reachable Add Transaction dialog (title required, description optional, amount, category, account; optional household). Households are shared money pools with historized split ratios, per-transaction overrides, and month-end settlement that appears in personal transactions. Person currency free; household currency must match (no conversion). App opens to dashboard; settings nested in profile menu."

## Clarifications

### Session 2026-08-08

- Q: What happens when a member leaves a household with unsettled household transactions? → A: Block leaving until all months with their household transactions are settled
- Q: Does household invite require invitee acceptance? → A: Pending invite; invitee must accept before membership and inclusion in the split
- Q: Can personal currency change after transactions exist? → A: Lock personal currency after the first personal transaction
- Q: How do settlement obligations appear in personal ledgers? → A: Pairwise settlement entries for each debtor→creditor obligation, visible on both sides
- Q: May users edit or delete past transactions? → A: Edit/delete allowed; changes in a settled month mark settlement stale and require re-settle
- Q: Which account receives settlement ledger entries? → A: Each member's default account (explicit default, else oldest active non-archived); settle fails if a member has no usable account
- Q: Which timezone defines calendar months? → A: UTC calendar months for dashboard and settlement period boundaries in v1

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sign In and Land on Dashboard (Priority: P1)

A person opens the application, signs in exclusively through their organization's or provider's OIDC identity, and lands on the dashboard for the current month. Unauthenticated visitors cannot use any money features.

**Why this priority**: Without secure sign-in and a home surface, no other value is reachable.

**Independent Test**: Sign in with a valid OIDC account and confirm the dashboard is shown; attempt to open a protected view without a session and confirm access is denied.

**Acceptance Scenarios**:

1. **Given** an unauthenticated visitor, **When** they open the application, **Then** they are prompted to sign in with OIDC and cannot view expense or income data.
2. **Given** a valid OIDC identity, **When** sign-in completes, **Then** they arrive on the dashboard for the current calendar month.
3. **Given** an authenticated user, **When** they sign out from the profile menu, **Then** protected data is no longer accessible until they sign in again.

---

### User Story 2 - Add Personal Income and Expense Transactions (Priority: P1)

A signed-in user records incomes and expenses through an Add Transaction dialog that is easy to open from anywhere in the app. Each transaction has a required title, optional description, amount, category, and personal account. Completing the dialog updates their cashflow immediately.

**Why this priority**: Recording money movement is the core job of the product.

**Independent Test**: From multiple screens, open Add Transaction, save an income and an expense on personal accounts, and confirm both appear in the user's transaction list with exact amounts.

**Acceptance Scenarios**:

1. **Given** an authenticated user with at least one account and category, **When** they open Add Transaction from the dashboard, **Then** the dialog appears without leaving the current context.
2. **Given** the Add Transaction dialog, **When** they submit a valid expense (title, amount, category, account), **Then** the expense is saved and reflected in their totals for that month.
3. **Given** the Add Transaction dialog, **When** title, amount, category, or account is missing, **Then** the system prevents save and explains what is required.
4. **Given** an authenticated user on a non-dashboard screen, **When** they use the global Add Transaction entry point, **Then** the same dialog is available.
5. **Given** an existing personal transaction owned by the user, **When** they edit or delete it, **Then** the change is persisted (or removed) and reflected in their transaction list with exact amounts.

---

### User Story 3 - Monthly Sankey Cashflow Overview (Priority: P2)

On the dashboard, the user sees a Sankey-style overview for a selected month: incomes on the left, total cashflow in the middle, and expenses plus leftover (or shortfall) on the right. Amounts match the underlying transactions exactly.

**Why this priority**: The overview is the primary way users understand their month after recording transactions.

**Independent Test**: Seed known incomes and expenses for a month and verify the Sankey nodes and leftover equal the independent arithmetic of those transactions.

**Acceptance Scenarios**:

1. **Given** a user with incomes and expenses in the current month, **When** they view the dashboard, **Then** the Sankey shows incomes on the left, combined cashflow in the middle, and expenses plus leftover or shortfall on the right.
2. **Given** expenses exceeding incomes in the month, **When** they view the overview, **Then** the right side clearly shows a negative leftover (shortfall) with the exact deficit.
3. **Given** a user viewing the dashboard, **When** they switch to another month that has data, **Then** the Sankey updates to that month's figures only.
4. **Given** a month with no transactions, **When** they view the dashboard, **Then** the overview shows zero cashflow in an understandable empty state (not an error).

---

### User Story 4 - Personal Accounts, Categories, Currency, and Profile Settings (Priority: P2)

The user manages personal accounts and categories, chooses their personal currency, and reaches settings from a profile menu (not as a top-level primary nav rivaling the dashboard). Visual design is clean and slightly Apple-inspired: calm hierarchy, generous spacing, clear typography, restrained chrome.

**Why this priority**: Transactions require accounts and categories; currency and settings complete personal setup.

**Independent Test**: Create an account and category, set currency, open settings from the profile menu, and confirm new transactions use those choices.

**Acceptance Scenarios**:

1. **Given** a newly signed-in user, **When** they complete personal setup (currency, at least one account, categories as needed), **Then** they can record transactions successfully.
2. **Given** an authenticated user, **When** they open the profile menu, **Then** they can reach settings nested there following common web patterns (avatar/name control → settings).
3. **Given** a user who has not yet recorded any personal transaction, **When** they change personal currency, **Then** the new currency is saved for future amounts.
4. **Given** a user who already has at least one personal transaction, **When** they attempt to change personal currency, **Then** the system blocks the change and explains that currency is locked.
5. **Given** any primary screen, **When** the user scans navigation, **Then** the dashboard is the natural home and settings are not competing as a primary destination.

---

### User Story 5 - Create Households with Historized Split Ratios (Priority: P3)

Users create households (shared money pools for couples or similar groups). When members are added, a default split ratio is defined and must remain historically auditable: later changes do not rewrite what ratio applied in the past.

**Why this priority**: Households enable shared expenses; historized ratios are required for fair, explainable splits.

**Independent Test**: Create a household, set a split, change the split later, and confirm past effective dates still report the old ratio while new periods use the new one.

**Acceptance Scenarios**:

1. **Given** an authenticated user, **When** they create a household with a currency matching their personal currency, **Then** the household is created and they are a member.
2. **Given** a household, **When** a member invites an existing OIDC-capable user by email/identity, **Then** a pending invite is created and the invitee is not yet a member and not part of the active split.
3. **Given** a pending household invite, **When** the invitee accepts and currencies match, **Then** they become a member and the active-member split ratios (updated to include them) sum to exactly 100%.
4. **Given** a household with an existing ratio, **When** any current member changes the default split, **Then** the new ratio applies from the change onward and the previous ratio remains visible in history.
5. **Given** a prospective member whose personal currency differs from the household currency, **When** someone tries to invite them or they try to accept, **Then** the system blocks joining and explains that currencies must match (no conversion).
6. **Given** an email/identity that does not belong to an existing user, **When** a member tries to invite them, **Then** the system rejects the invite and explains that the person must already be able to sign in.
7. **Given** a member who appears on unsettled household transactions in one or more months, **When** they or another member try to remove them from the household, **Then** the system blocks the leave/removal and explains which months must be settled first.

---

### User Story 6 - Household Transactions and Per-Transaction Split Overrides (Priority: P3)

When adding a transaction, the user may optionally assign it to a household. By default the household's effective split ratio for that time is used; optionally the user overrides the split for that transaction only.

**Why this priority**: Shared spending is incomplete without household tagging and fair default splits.

**Independent Test**: Add two household expenses—one with default split, one overridden—and confirm each stores/uses the intended ratios for later settlement math.

**Acceptance Scenarios**:

1. **Given** a user in a household with accounts in the household currency, **When** they add an expense marked for that household without overriding split, **Then** the household default split effective on the transaction date is applied.
2. **Given** the Add Transaction dialog for a household expense, **When** they override the split ratio, **Then** that override is stored with the transaction and used instead of the household default for settlement of that item.
3. **Given** a household transaction paid from a member's account, **When** that member views personal cashflow, **Then** the full amount paid is reflected as money leaving (or entering) their account.

---

### User Story 7 - Settle a Household for a Month (Priority: P3)

At month end (or when members choose to settle a month), the system totals household-tagged transactions, compares what each member paid versus what they owed under each transaction's effective split, and calculates who owes whom. Settlement results appear as transactions on each person's account because they represent real money to transfer.

**Why this priority**: Settlement is the fairness payoff of household tracking and must be mathematically correct and visible in personal ledgers.

**Independent Test**: With a known set of household payments and splits for a month, run settlement and verify net obligations and resulting personal settlement transactions match hand calculation.

**Acceptance Scenarios**:

1. **Given** a household with multiple members and household transactions in a month, **When** any current member runs settle for that month, **Then** the system shows who owes whom and the exact amounts.
2. **Given** a completed settlement with multiple obligations, **When** each member views their transactions, **Then** they see pairwise settlement entries for each debtor→creditor obligation that affects them (not a single anonymous net line).
3. **Given** settlement amounts, **When** all members' net positions are summed, **Then** the net across the household is exactly zero (within the defined rounding rules).
4. **Given** a month with no unsettled household transactions, **When** a member attempts settle, **Then** the system indicates there is nothing to settle.
5. **Given** a month that was already settled, **When** a member edits or deletes a household transaction in that month, **Then** the month's settlement becomes stale (no longer considered settled) until re-settled.
6. **Given** a stale settled month, **When** a member re-settles, **Then** prior pairwise settlement entries for that month are voided or replaced and new obligations match the recalculated result.

---

### Edge Cases

- User tries to save a transaction with amount zero or an invalid amount format.
- Household split ratios that do not sum to 100%.
- Rounding remainders when splitting an amount that does not divide evenly across members.
- Member tries to leave a household while any month that includes their household transactions remains unsettled (must be blocked until those months are settled).
- Settlement attempted twice for the same household and month.
- Edit or delete of a household transaction in an already-settled month (settlement becomes stale until re-settle).
- User opens Add Transaction before any account or category exists.
- OIDC sign-in fails or is cancelled.
- Month containing only incomes or only expenses.
- Historized ratio change mid-month: transactions before vs after the change use the correct effective ratio.
- Attempt to assign a household to a transaction when the paying account's currency differs from the household currency.
- User attempts to change personal currency after their first personal transaction (must be blocked).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow sign-in only via OIDC; password/local account creation MUST NOT be offered as an alternate login method.
- **FR-002**: System MUST open the dashboard as the default destination after successful authentication and when opening the app while already signed in.
- **FR-003**: System MUST provide a globally reachable Add Transaction action that opens a dialog from any primary application view.
- **FR-004**: Users MUST be able to create transactions that are either income or expense.
- **FR-005**: Each transaction MUST require title, amount, category, and account; description MUST be optional.
- **FR-024**: Users MUST be able to edit or delete their transactions; if a change affects a household month that was settled, that settlement MUST become stale until re-settled.
- **FR-006**: Users MUST be able to optionally associate a transaction with one household they belong to.
- **FR-007**: Users MUST be able to manage personal accounts used as sources/destinations for transactions.
- **FR-008**: Users MUST be able to manage categories used to classify transactions.
- **FR-009**: Users MUST be able to choose a personal currency from supported currencies before their first personal transaction; after the first personal transaction, personal currency MUST be locked and MUST NOT be changeable in v1.
- **FR-010**: Users MUST be able to create households with a single household currency that never mixes currencies (no conversion). Creating a household MUST also create an initial split-ratio version where the creator holds 100% (10000 basis points).
- **FR-011**: Household members MUST be invited by email or identity of an existing OIDC-capable user; membership MUST begin only after the invitee accepts; pending invitees MUST NOT appear in the active split; each member's personal currency MUST equal the household currency.
- **FR-012**: When members are added or ratios are set, the household MUST store a default split ratio across members that sums to exactly 100% (stored as basis points totaling 10000; UI may show percentages).
- **FR-013**: Split ratio changes MUST be historized with effective timing so past transactions continue to resolve against the ratio that applied at their time.
- **FR-014**: Users MUST be able to override split ratio on an individual household transaction; absent an override, the household's effective default ratio for that transaction's time MUST apply.
- **FR-015**: The dashboard MUST present a Sankey-style monthly overview with incomes on the left, full cashflow in the middle, and expenses plus leftover or shortfall on the right.
- **FR-016**: Users MUST be able to view the dashboard overview for different **UTC** calendar months.
- **FR-017**: Any current household member MUST be able to run a settle action for a household **UTC** month that computes who owes whom from paid vs owed shares.
- **FR-018**: Settlement MUST create visible pairwise personal transactions for each debtor→creditor obligation (visible on both sides) representing the money to pay or receive. Each settlement transaction MUST post to that member's **settlement account**: their marked default account if set, otherwise their oldest active (non-archived) account; if any affected member has no usable account, settle MUST fail with a clear error and write nothing.
- **FR-019**: Settings MUST be nested under a profile menu pattern consistent with common web applications; primary navigation MUST emphasize dashboard and core money tasks over settings.
- **FR-020**: Visual design MUST follow a calm, slightly Apple-inspired direction (clarity, spacing, restrained controls) without Apple trademarks; treated as qualitative UX guidance validated in review, not a timed automated metric.
- **FR-025**: Users MUST be able to mark one personal account as their default account for settlement posting.
- **FR-026**: System MUST validate and encode untrusted input at trust boundaries (transactions, households, invites, settings) to prevent injection and XSS; API errors MUST NOT reflect raw unescaped attacker-controlled HTML/script.
- **FR-021**: Users MUST be able to sign out from the profile menu.
- **FR-022**: System MUST present household split history so users can see which ratio applied in the past.
- **FR-023**: System MUST block a member from leaving a household (and MUST block removing that member) until every calendar month that includes household transactions involving that member has been settled.

### Security Requirements *(mandatory when feature touches auth, sessions, or expense data)*

- **SR-001**: System MUST authenticate users exclusively through OIDC before any access to personal or household financial data.
- **SR-002**: System MUST deny a user from reading or modifying another user's personal accounts, categories, or non-shared transactions (including GET by id and list leakage).
- **SR-003**: System MUST allow household data access only to current members of that household and MUST deny household reads/mutations after membership ends, while retaining that user's own historical personal transactions (including settlement rows on their ledger).
- **SR-004**: System MUST allow any current household member to change that household's default split ratios and to trigger settlement for that household.
- **SR-005**: System MUST NOT expose OIDC tokens, secrets, or session credentials in user-visible errors or shareable URLs.

### Calculation Requirements *(mandatory when feature involves amounts, totals, balances, or conversions)*

- **CR-001**: System MUST represent all monetary values with exact decimal/fixed-point semantics for the currency's minor units; floating-point money is forbidden.
- **CR-002**: Dashboard Sankey totals MUST equal the sum of included personal incomes and expenses for the selected month under the stated rules (leftover = incomes − expenses).
- **CR-003**: For each household transaction, each member's owed share MUST equal amount × effective split ratio for that member, with a single documented rounding rule applied so that the sum of shares equals the transaction amount exactly.
- **CR-004**: Settlement MUST set each member's balance to (total paid by member for household transactions in the period) − (total owed by member for those transactions), then produce pairwise debtor→creditor obligations such that the sum of all net positions is zero.
- **CR-005**: Settlement personal transactions MUST use the same currency as the household and exact settled amounts per pairwise obligation (no silent rounding drift between summary and ledger entries).
- **CR-006**: Effective split for a transaction MUST be the per-transaction override if present; otherwise the historized household default ratio in effect for that transaction's date/time.
- **CR-007**: System MUST reject household currency mismatches rather than converting.
- **CR-009**: System MUST reject personal currency changes once the user has one or more personal transactions (no conversion of historical amounts).
- **CR-008**: System MUST allow re-settlement of a household month: prior settlement transactions for that month MUST be voided or replaced, and obligations MUST be recalculated from the current household transactions and effective splits so the ledger stays consistent and nets to zero. Editing or deleting a household transaction in a settled month MUST mark that settlement stale until re-settlement completes.

### Key Entities *(include if feature involves data)*

- **Person (User)**: An individual identified via OIDC; has personal currency, profile access to settings, and owns personal accounts and transactions.
- **Account**: A personal store of money (e.g., bank or cash) belonging to one user; currency aligns with the owner's personal currency for v1; at most one account per user is marked default for settlement posting.
- **Glossary — split shares**: Product language uses percentages totaling 100%; persistence and APIs use integer **basis points** (`shareBps`) totaling **10000**.
- **Category**: A label for classifying incomes or expenses.
- **Transaction**: An income or expense with title, optional description, amount, category, account, effective date, optional household link, and optional per-transaction split override.
- **Household**: A named shared pool with a single currency and membership list.
- **Household Membership**: Association of a person to a household after invite acceptance; required for shared visibility and settlement participation.
- **Household Invite**: Pending invitation to join a household; becomes membership only on accept; does not participate in splits until accepted.
- **Split Ratio Version**: Historized default share percentages (or equivalent weights) for household members, with effective period, always totaling 100%.
- **Settlement**: A calculated month result for a household: member paid/owed totals, pairwise who-owes-whom obligations, and resulting personal settlement transactions; may become stale if underlying household transactions change.
- **Monthly Cashflow Overview**: Derived view for a person and month powering the Sankey (incomes, expenses, leftover/shortfall).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: New users can complete OIDC sign-in and reach the dashboard in under 2 minutes (excluding third-party IdP downtime).
- **SC-002**: Users can open Add Transaction from any primary screen in one intentional action (e.g., one primary control) and save a valid transaction in under 60 seconds.
- **SC-003**: For sample months with known fixtures, 100% of Sankey income total, expense total, and leftover match independent summation of source transactions.
- **SC-004**: For sample household months, 100% of settlement obligations match independent hand calculation from paid amounts and effective splits, and household net sums to zero.
- **SC-005**: After settlement, 100% of affected members can see corresponding settlement transactions in their personal transaction list with exact amounts.
- **SC-006**: In acceptance tests, a user cannot access another user's personal transactions or a household they do not belong to.
- **SC-007**: In qualitative UX review, first-time testers can locate settings via the profile menu without guided help (manual checklist; not a release-blocking automated gate).
- **SC-008**: Split history review shows the correct past ratio for a changed household in 100% of historization test cases.

## Assumptions

- Supported currencies are standard labeled currencies with defined minor units (e.g., two-decimal currencies); exotic currency edge cases beyond minor-unit scale are out of scope for v1.
- Dashboard and settlement periods use **UTC calendar months** (`YYYY-MM` in UTC) for all users and households in v1 (deterministic; no per-user TZ conversion).
- Settlement ledger posting uses each member's default account, else oldest active account; settle is all-or-nothing if any member lacks a usable account.
- Invite accept and settle/re-settle (including stale marking paired with edits) run in single database transactions so partial writes cannot leave inconsistent household state.
- Personal Sankey cashflow includes all transactions on the user's accounts for the month, including full amounts of household-tagged payments they paid (actual money movement), plus settlement transactions once created.
- Categories distinguish income vs expense usability (or are filterable) so users can classify both kinds of transactions.
- Household membership is established by inviting existing users by email/identity; invitees must already be able to sign in via OIDC and must accept the pending invite before joining (no shareable invite-link join flow in v1).
- Rounding rule default (unless overridden later): allocate exact shares in minor units and assign any remainder of 1 minor unit deterministically to members in a stable member order so shares always sum to the original amount.
- No currency conversion is in scope now or implied by UX.
- Apple-inspired means visual/UX cues (clarity, depth restraint, spacing), not use of Apple trademarks, system fonts licensing claims, or platform lock-in.
- A person may belong to multiple households.
- v1 targets a responsive web experience suitable for desktop and mobile browsers.
