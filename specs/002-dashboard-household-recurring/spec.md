# Feature Specification: Dashboard, Household Overview & Recurring Transactions

**Feature Branch**: `002-dashboard-household-recurring`

**Created**: 2026-08-08

**Status**: Draft

**Input**: User description: "Improve Sankey (incomes left → summed middle → expenses by category right); invite any email with notification and 7-day expiring link; monthly who-owes-whom overview especially for current month; multi-month income vs expense bar chart; indicate household/shared txs on personal dashboard; fix Sankey label clipping; recurring personal/household transactions; household dashboard mirroring personal plus who-owes-whom; opening/start balance per account with current account balances on the dashboard; transfers between own accounts."

## Clarifications

### Session 2026-08-08

- Q: Should account balances on the personal dashboard always show the live all-time current balance, or change with the selected dashboard month (as-of end of that month)? → A: Always live current balance (ignore month picker)
- Q: Are transfers between a user’s own accounts in scope for this feature (so balances stay correct when money moves between accounts)? → A: In scope: explicit transfers between two own accounts (overall balance-neutral)
- Q: May an account’s opening/starting balance be negative (e.g. credit card already carrying a balance)? → A: Allow negative opening balances
- Q: What kinds of recurring definitions are in scope for v1? → A: Recurring income and expense (personal + household scope as already specified)
- Q: How should a recurring series end in v1? → A: Indefinite until disabled or deleted (no end date)
- Q: (analyze remediation) How are settlement inflows vs outflows determined for account balance? → A: Via linked SettlementTransfer: fromUserId = outflow, toUserId = inflow
- Q: (analyze remediation) Must transfers be voidable? → A: Yes — owner void/delete sets voidedAt; both balances restore (FR-024)
- Q: (analyze remediation) Who may edit household-scoped recurring definitions? → A: Any active household member (personal = owner only)
- Q: If a recurring definition is created (or becomes active) after its dayOfMonth has already passed in the current UTC month, should that month still get a generated transaction? → A: Skip current month; first occurrence is next month’s dayOfMonth
- Q: If a definition was already active but generation did not run on the occurrence day, should a later run still create that month’s transaction? → A: Catch up missed months while the definition was active (idempotent; limited lookback OK); FR-025 create/activate skip still applies

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Corrected Personal Sankey Cashflow (Priority: P1)

A signed-in user opens the personal dashboard and sees a Sankey where **individual incomes** appear on the left, combine into a **middle total cashflow** node, and then flow into **expense categories** (and leftover/shortfall) on the right—so incomes and expense destinations are visible in one diagram. Labels are fully readable (not clipped by chart edges).

**Why this priority**: The Sankey is the primary overview and currently misrepresents the intended left/middle/right story.

**Independent Test**: Seed multiple income categories and expense categories for a month; verify left nodes are incomes, middle is total income cashflow, right nodes are expense categories plus leftover; all labels fully visible.

**Acceptance Scenarios**:

1. **Given** a month with two incomes and expenses in two categories, **When** the user views the personal Sankey, **Then** left nodes show each income source (or income category totals), the middle shows combined income cashflow, and the right shows expense category totals plus leftover or shortfall.
2. **Given** expenses exceeding incomes, **When** viewing the Sankey, **Then** the shortfall is shown clearly on the right without implying expenses were sources on the left.
3. **Given** any non-empty month overview, **When** the Sankey renders, **Then** no node labels are cut off by the left or right chart boundaries.
4. **Given** a month whose income or expense labels are long (longer than the usual side space), **When** the Sankey renders, **Then** the **full** text of every left-side and right-side label is visible — not cut off, ellipsized, or hidden by either edge. The chart may grow or scroll horizontally to make room.
5. **Given** an empty month, **When** viewing the dashboard, **Then** an empty state is shown without a broken diagram.

---

### User Story 2 - Household Indicator on Personal Transaction History (Priority: P1)

On the personal dashboard transaction list, the user can tell at a glance which transactions are household/shared (e.g., icon or clear badge) versus purely personal.

**Why this priority**: Users asked for this explicitly and it unblocks comfort with keeping a personal-only dashboard as the home view.

**Independent Test**: Create one personal and one household-tagged transaction; confirm only the household one shows the shared indicator on the personal list.

**Acceptance Scenarios**:

1. **Given** a household-tagged expense on the user’s account, **When** they view the personal transaction history, **Then** that row shows a shared/household indicator.
2. **Given** a personal-only transaction, **When** they view the list, **Then** no household/shared indicator is shown.
3. **Given** a settlement transaction tied to a household, **When** shown in the list, **Then** it is also marked as household-related (or equivalently indicated as settlement/shared).

---

### User Story 3 - Account Opening Balance and Dashboard Balances (Priority: P1)

When creating (or editing) an account, the user can enter a **starting balance**. The personal dashboard shows each account’s **current balance** derived from that start value plus all subsequent movements on the account.

**Why this priority**: Without balances, the dashboard cannot answer “how much money do I have?”—a basic expectation alongside cashflow charts.

**Independent Test**: Create an account with a known start balance, add income, expense, and a transfer involving that account; verify dashboard balance equals FR-021 in exact minor units and that transfers do not change the user’s total across accounts.

**Acceptance Scenarios**:

1. **Given** a user creating an account, **When** they set a starting balance (including zero or negative), **Then** the account stores that opening amount in the account currency.
2. **Given** an account with start balance S and later income I and expense E on that account, **When** the user views the personal dashboard, **Then** the account balance shown equals S + I − E (exact), including any settlement transactions posted to that account.
3. **Given** multiple accounts, **When** viewing the dashboard, **Then** each account’s current balance is listed (and a total across accounts may be shown if helpful, still exact).
4. **Given** an existing account, **When** the user updates the starting balance, **Then** displayed current balances recompute from the new start and all account transactions.
5. **Given** the user changes the dashboard month selection, **When** viewing account balances, **Then** balances remain the live all-time current values (month picker does not change them).
6. **Given** two of the user’s accounts in the same currency, **When** the user records a transfer of amount T from account A to account B, **Then** A’s current balance decreases by T, B’s increases by T, and the sum of the user’s account balances is unchanged by the transfer.
7. **Given** a transfer, **When** viewing the personal transaction history, **Then** the transfer is distinguishable from ordinary income/expense (and does not distort Sankey income/expense totals as if it were income or expense).
8. **Given** a transfer of amount T between A and B, **When** the owner voids/deletes it, **Then** both accounts’ current balances match FR-021 as if the transfer never existed.

---

### User Story 4 - Multi-Month Income vs Expense Bars (Priority: P2)

The personal dashboard includes a second chart: for several consecutive months, each month has two bars—total income and total expenses—so the user can quickly see whether they consistently spend more than they earn.

**Why this priority**: Trend visibility is a core “first look” need after the Sankey is corrected.

**Independent Test**: Seed three months with known totals; verify each month shows two bars with exact income and expense totals matching source transactions, and that horizontal money guides with amount labels are visible (no full-height caption, no vertical month lines).

**Acceptance Scenarios**:

1. **Given** at least three months of data, **When** the user views the bar chart, **Then** each displayed month shows one income bar and one expense bar.
2. **Given** known fixtures, **When** comparing bars to independent sums, **Then** bar heights/values match exact month totals.
3. **Given** a month with only incomes or only expenses, **When** viewing the chart, **Then** the missing side shows zero (not an error).
4. **Given** a non-empty trend window, **When** viewing the bar chart, **Then** faint horizontal money guides cross the plot at round amounts below the tallest bar, each labeled once with that amount; the peak / full-height amount is not stated as a label or legend, and there are no vertical lines between months.

---

### User Story 5 - Household Dashboard with Who-Owes-Whom (Priority: P2)

The user opens a **household dashboard** that mirrors the personal dashboard’s overview charts (corrected Sankey, multi-month bars, month navigation) for household-scoped activity, and additionally shows an **up-to-date who-owes-whom overview** for the selected month—especially useful for the current running month even before a formal settle.

**Why this priority**: Personal view stays home; household needs its own overview plus live fairness status.

**Independent Test**: With two members and household expenses in the current month, open household dashboard and verify charts use household data and who-owes-whom matches hand calculation of paid vs owed under effective splits.

**Acceptance Scenarios**:

1. **Given** an active household member, **When** they open the household dashboard, **Then** they see Sankey and bar-trend overviews scoped to that household’s transactions (not personal-only mix-ins unrelated to the household).
2. **Given** household transactions in the selected month, **When** viewing who-owes-whom, **Then** the overview lists each directed obligation (or equivalent clear net positions) with exact amounts for the current calculation.
3. **Given** the current UTC month with no formal settlement yet, **When** viewing who-owes-whom, **Then** amounts reflect a live calculation from current household transactions and effective splits.
4. **Given** a month that was settled and later marked stale, **When** viewing who-owes-whom, **Then** the UI indicates settlement status (e.g., settled / stale / live preview) without hiding the live calculated obligations.
5. **Given** a non-member, **When** they try to open the household dashboard, **Then** access is denied.

---

### User Story 6 - Invite Anyone by Email with Expiring Link (Priority: P2)

A household member can invite **any email address**. The invitee receives an **email notification** with a link. If they have no identity in the OIDC provider, they still cannot log in until they do; unused invites **expire** after a fixed period (default 7 days). Existing users accept as today (pending → accept with split).

**Why this priority**: Unblocks onboarding partners who are not yet in the IdP directory while keeping OIDC-only login.

**Independent Test**: Invite a never-seen email; confirm invite is stored pending with expiry and an email send is attempted; after expiry the link cannot be used; invite of an existing user still works.

**Acceptance Scenarios**:

1. **Given** a household member, **When** they invite an arbitrary email, **Then** a pending invite is created and an email notification is sent (or queued) containing a join/accept link.
2. **Given** an invite to an email with no Tracker/OIDC user yet, **When** the recipient opens the link without being able to authenticate, **Then** they are guided to sign in via OIDC and cannot access household data until authentication succeeds.
3. **Given** an invite older than the expiry window (7 days by default), **When** someone uses the link, **Then** the system rejects it as expired.
4. **Given** an invite to an existing user’s email, **When** they sign in and accept before expiry, **Then** membership proceeds with split confirmation as before.
5. **Given** a non-member, **When** they attempt to create invites, **Then** the action is denied.

---

### User Story 7 - Recurring Transactions (Priority: P3)

Users define recurring transaction templates (personal or household). When a date or date rule matches, the system creates the corresponding transaction entries automatically.

**Why this priority**: High convenience after core overview and invite flows; depends on existing transaction/household models.

**Independent Test**: Define a monthly personal recurring expense; advance/simulate the occurrence date; confirm a transaction is created once with correct amount/account/category (and household tag if configured).

**Acceptance Scenarios**:

1. **Given** a user, **When** they create a recurring personal income or expense definition (amount, category, account, schedule), **Then** it is saved and listed for management.
2. **Given** a recurring household income or expense definition the user is allowed to create, **When** an occurrence is due, **Then** a household-tagged transaction is created on the payer (or receiving) account using the definition’s defaults (including default or specified split behavior for expenses).
3. **Given** an occurrence already generated for a period, **When** generation runs again, **Then** it does not create a duplicate for that same occurrence.
4. **Given** a recurring definition that is disabled or deleted, **When** future dates pass, **Then** no new transactions are created from it.
5. **Given** a user configuring a schedule, **When** they set recurrence, **Then** only monthly-on-calendar-day is offered (day 31 maps to the last day of shorter months).
6. **Given** an active recurring definition with no end date, **When** successive months become due, **Then** occurrences continue to generate until the definition is disabled or deleted.
7. **Given** a household-scoped recurring definition created by member A, **When** active member B updates or disables it, **Then** the change is allowed; a non-member is denied.
8. **Given** today is after this UTC month’s occurrence date for a new or newly activated definition, **When** generation runs, **Then** no transaction is created for the current month; the first occurrence is the next UTC month on its mapped calendar day.
9. **Given** a definition that was already active on a prior month’s occurrence date with no occurrence row yet, **When** generation runs later, **Then** that month’s transaction is created once (catch-up), without violating FR-025 for create/activate.

---

### Edge Cases

- Sankey with many or **long** income or expense labels (long category names, later settlement labels that include a household name, and similar): labels on **both** the left and the right MUST remain fully readable. The chart MAY grow horizontally or scroll; it MUST NOT clip, wrap off-canvas, or truncate labels to fit a fixed width.
- Month with incomes but no expenses (leftover equals all income).
- Month with expenses but no incomes (shortfall shown; left side empty/zero incomes).
- Bar chart when some months in the window have no data.
- Income vs expenses bars whose peak is too small for a round intermediate amount: money guides MAY be omitted; the chart MUST still not invent a full-height caption or vertical month lines.
- Invite email delivery failure (invite still recorded; user sees a clear retry/error state without leaking secrets).
- Invite accepted after the invitee later obtains an OIDC login for that email.
- Who-owes-whom when all members’ nets are zero.
- Recurring occurrence on a day that does not exist in a month (e.g., 31st → last day of month).
- Recurring household definition when membership or currency no longer valid.
- Account starting balance of zero vs omitted (treat omitted as zero).
- Negative opening/starting balance (allowed; stored and used in FR-021 as-is).
- Negative current balance after large expenses (allowed; shown clearly).
- Editing starting balance after many transactions (balance updates without rewriting history).
- Transfer between the same account (must be rejected).
- Transfer with amount ≤ 0 (must be rejected).
- Transfer involving an account the user does not own (must be rejected).
- Voiding a transfer restores both account balances (single-row void; no partial void).
- Household Sankey month with only household expenses (no household incomes): shortfall on the right; left incomes empty/zero.
- Household recurring definition edited or disabled by a different active member than the creator (allowed in v1).
- Recurring definition created or re-activated after this month’s occurrence date has passed (skip current month; first run next month).
- Active definition missed its occurrence day because generation did not run (later catch-up creates that month once).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Personal Sankey MUST place income sources on the left, a combined cashflow node in the middle fed only by those incomes, and expense category totals (plus leftover or shortfall) on the right.
- **FR-002**: Personal Sankey totals MUST remain mathematically exact (leftover = income total − expense total) under the existing minor-unit rules.
- **FR-003**: Sankey node labels on **both** the left and the right MUST be fully visible. The entire label text MUST be shown (not cut off, shortened with an ellipsis, or hidden by the chart’s left or right edges). When a label is longer than the usual side space, the chart MUST add side space or grow horizontally so the full text still fits. Horizontal scrolling of the chart area is allowed; clipping or truncating labels is not.
- **FR-004**: Personal transaction history MUST visually indicate household/shared transactions (icon and/or badge acceptable).
- **FR-005**: Personal dashboard MUST include a multi-month bar chart with two bars per month (income total and expense total) for a fixed recent window (default: last 6 UTC months including the current month).
- **FR-027**: The income vs expenses bar chart (personal and household) MUST show faint **horizontal** money guides at round amounts below the tallest bar so a viewer can judge height without hovering. Each guide MUST be labeled once with that amount. The chart MUST NOT state the full-height (peak) amount as a label or legend caption, and MUST NOT draw vertical lines between months.
- **FR-006**: System MUST provide a household dashboard for each household the user belongs to, with the same overview chart types as personal (Sankey + multi-month bars) scoped to household activity.
- **FR-007**: Household dashboard MUST show who-owes-whom for the selected UTC month as a live calculation from current household transactions and effective splits, including the current running month before formal settlement.
- **FR-008**: Household dashboard MUST indicate whether the selected month has an active settlement, a stale settlement, or live-only preview.
- **FR-009**: Household members MUST be able to invite any email address (not only existing Tracker users).
- **FR-010**: Creating an invite MUST trigger an email notification containing an accept/join link.
- **FR-011**: Invite links MUST expire after 7 days by default; expired links MUST NOT grant membership.
- **FR-012**: Login MUST remain OIDC-only; invitees without a usable OIDC identity MUST NOT access household data until they can authenticate.
- **FR-013**: Users MUST be able to create, list, update, disable, and delete recurring transaction definitions; v1 MUST NOT require an end date—series run indefinitely until disabled or deleted.
- **FR-014**: Recurring definitions MUST support personal scope and household scope, and MUST support both income and expense transaction kinds.
- **FR-015**: When a recurring occurrence is due, the system MUST create the corresponding transaction exactly once for that occurrence.
- **FR-016**: Recurring schedule configuration MUST support monthly recurrence on a chosen calendar day only (v1); if that day does not exist in a month, the occurrence MUST fall on the last day of that month.
- **FR-025**: When a recurring definition is created or becomes active after the current UTC month’s occurrence date is already strictly before today (UTC), the system MUST NOT generate an occurrence for the current month; the first eligible month is the next UTC month.
- **FR-026**: For months in which a definition was already active on the occurrence date, if no occurrence exists yet and the occurrence date is on or before today (UTC), generation MUST create that month’s transaction exactly once (catch-up). This MUST NOT override FR-025 for the create/activate month. Lookback MAY be limited (e.g. current + previous UTC month) as long as FR-015 idempotency holds.
- **FR-017**: Non-members MUST NOT access household dashboards, invites, or household recurring definitions.
- **FR-018**: Users MUST be able to set an opening/starting balance when creating an account (default zero if omitted); negative opening balances MUST be allowed.
- **FR-019**: Users MUST be able to edit an account’s starting balance later (including changing to or from a negative value).
- **FR-020**: Personal dashboard MUST show the current balance for each of the user’s accounts; these balances MUST be live all-time values and MUST NOT change when the user selects a different dashboard month.
- **FR-021**: Current account balance MUST equal starting balance plus sum of incomes, settlement inflows, and transfer inflows on that account minus sum of expenses, settlement outflows, and transfer outflows on that account (voided transactions excluded). Settlement direction: for a non-voided `type=settlement` row on the account, treat as **outflow** when the linked `SettlementTransfer.fromUserId` equals the transaction’s `userId`, and as **inflow** when `SettlementTransfer.toUserId` equals the transaction’s `userId` (both legs store `amountMinor > 0`).
- **FR-022**: Users MUST be able to create an explicit transfer moving an exact amount from one of their accounts to another of their accounts (same personal currency); a transfer MUST NOT change the sum of the user’s account balances.
- **FR-023**: Transfers MUST NOT be counted as income or expense in personal Sankey or multi-month income/expense bar totals.
- **FR-024**: Users MUST be able to void (delete) a transfer they own; voiding MUST set `voidedAt` on that single transfer row and MUST restore both accounts’ current balances as if the transfer never applied (no partial void).

### Security Requirements

- **SR-001**: Invite accept links MUST be unguessable and single-household scoped; expired or invalid tokens MUST fail closed.
- **SR-002**: Email content MUST NOT include session secrets or OIDC tokens.
- **SR-003**: Household dashboard and who-owes-whom data MUST be visible only to active household members.
- **SR-004**: Personal recurring definitions MUST be creatable/editable/deletable only by their owning user. Household-scoped recurring definitions MUST be creatable/editable/disableable/deletable by any **active** member of that household (not creator-only).

### Calculation Requirements

- **CR-001**: Sankey income total MUST equal the sum of personal income transactions in the month; expense category nodes MUST sum to total expenses; leftover MUST equal income − expense (exact minor units).
- **CR-002**: Multi-month bars MUST use the same month bucketing (UTC calendar months) and exact totals as the Sankey for each month.
- **CR-003**: Live who-owes-whom MUST use the same paid-vs-owed and pairwise (or equivalent zero-sum) rules as settlement calculation, without requiring a persisted settlement to display preview amounts.
- **CR-004**: Recurring-generated amounts MUST use the same integer minor-unit representation as manual transactions.
- **CR-005**: Account starting balance and current balance MUST use integer minor units in the account currency; current balance MUST match the formula in FR-021 exactly for fixture data.
- **CR-006**: A transfer of amount T MUST decrease the source account by exactly T and increase the destination account by exactly T (same currency, integer minor units); net change across both accounts MUST be zero; after void, both accounts MUST match balances computed without that transfer.

### Key Entities

- **Account (extended)**: Includes opening/starting balance in minor units; current balance is derived (not a separately editable ledger total).
- **Transfer**: A personal movement of funds between two accounts owned by the same user; affects account balances but is not income or expense for cashflow charts.
- **Cashflow Overview (personal)**: Month-scoped incomes-by-source, expenses-by-category, leftover; powers Sankey. Also surfaces per-account current balances.
- **Trend Overview**: Series of monthly income and expense totals for the bar chart window.
- **Household Dashboard Overview**: Household-scoped charts plus who-owes-whom snapshot for a month.
- **Who-Owes-Whom Snapshot**: Directed obligations (or nets) for a household month, with settlement status (live / active / stale).
- **Household Invite**: May target any email; includes opaque token, expiry timestamp, email delivery state; pending until accepted, declined, cancelled, or expired.
- **Recurring Transaction Definition**: Template with kind (income or expense), amount, currency, category, account, optional household + split behavior (for household expenses), schedule rule, active flag, and occurrence tracking to prevent duplicates.
- **Recurring Occurrence**: A specific due instance tied to a definition and period key (e.g., 2026-08) used for idempotent generation.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In fixture reviews, 100% of personal Sankey months show incomes on the left and expense categories on the right with leftover matching independent arithmetic.
- **SC-002**: In UI review of non-empty months, 100% of Sankey labels on the left and on the right are fully readable (no clipping or truncation at either edge), including months whose labels are longer than the usual side space.
- **SC-003**: 100% of household-tagged personal transactions show a shared indicator in the personal history list in acceptance tests.
- **SC-004**: For a 6-month fixture set, 100% of bar-chart month pairs match independent income/expense sums.
- **SC-011**: In UI review of non-empty trend windows, 100% of income vs expense bar charts (personal and household) show horizontal money guides with amount labels, do not caption the full-height amount, and do not draw vertical month lines.
- **SC-005**: For sample household months, live who-owes-whom matches hand calculation in 100% of tested cases; household net sums to zero.
- **SC-006**: Inviting a new email creates a pending invite and triggers an email send attempt in 100% of acceptance runs; expired links fail in 100% of expiry tests.
- **SC-007**: Recurring definitions generate exactly one transaction per due occurrence in 100% of generation tests (no duplicates on rerun).
- **SC-008**: Non-members cannot open household dashboards in acceptance tests.
- **SC-009**: For accounts with known start balances and transaction fixtures (including transfers), 100% of dashboard current balances match independent application of FR-021.
- **SC-010**: In transfer fixtures, source and destination balances move by exactly T and the user’s total across accounts is unchanged; Sankey/bar income and expense totals exclude transfer amounts in 100% of tested cases.

## Assumptions

- UTC calendar months remain the period boundary for dashboards, bars, who-owes-whom, and recurring monthly rules.
- Personal Sankey “income sources” default to aggregating by income **category** (clear, consistent with expense-by-category on the right). If a month has uncategorized incomes, they appear under a single “Uncategorized” income node.
- Sankey label readability (FR-003 / SC-002) is a standing layout rule for every cashflow Sankey (personal and household). Later features that add longer node names (for example settlement labels that include a household name) MUST still satisfy it; they MUST NOT assume a fixed side inset is enough.
- Multi-month bar window defaults to **6** UTC months ending at the currently selected/current month.
- Income vs expenses bar money guides (FR-027 / SC-011) are a standing layout rule for that diagram on personal and household dashboards. Later bar charts that reuse the same visual pattern MUST keep horizontal amount guides only — not a full-height caption and not vertical month lines.
- Household Sankey uses household-tagged transactions for the household currency; member personal incomes unrelated to the household are out of scope for the household Sankey. Household income/expense nodes aggregate by **category name** across members (name collisions merge); a month with no household incomes shows empty/zero left side and shortfall as needed.
- Invite schema migration from 001: existing pending invites MUST receive `inviteeEmail` backfilled from the invitee user’s email; `inviteeUserId` becomes optional for new email-only invites; open pending rows without a usable email are cancelled; token hash + `expiresAt` MUST be set for any pending invite that remains usable (or those invites are cancelled and must be re-sent). Token accept (`/invites/token/...`) is the primary path for email invites; legacy accept-by-invite-id remains for invites that already have `inviteeUserId` bound.
- Live who-owes-whom uses the same split/remainder rules as settlement preview; formal settle remains a separate explicit action.
- Invite expiry defaults to **7 days** from creation; resend may refresh expiry (implementation detail left to plan) but product requires expiry enforcement.
- Email delivery uses a configured outbound mail capability; exact vendor is a planning concern.
- OIDC-only login is unchanged: email invite does not create a password account.
- Recurring generation runs when the application processes due jobs (background or on authenticated use)—exact trigger mechanism is a planning concern as long as occurrences are idempotent and timely within a day of becoming due.
- Existing personal dashboard remains the default home; household dashboard is reachable from household navigation.
- Weekly and custom-interval recurrence are out of scope for v1.
- Starting balance is an opening amount for the account (not a dated historical transaction); all listed transactions after creation still affect current balance from that opening point.
- Existing accounts without a stored start balance are treated as starting at zero until the user sets one.
- Account balances on the personal dashboard are always live/current (all non-voided movements since opening); month navigation applies only to cashflow charts (Sankey, bars), not to balances.
- Inter-account transfers are in scope for this feature; v1 transfers are same-currency only (aligned with locked personal currency / no conversion).
- Negative opening balances are allowed (no separate liability account type in v1).
- Recurring v1 covers income and expense in both personal and household scopes; household income uses household tagging without requiring expense-style split settlement treatment beyond existing household income rules from the base app.
- Recurring series have no end-date field in v1; stoppage is only via disable or delete.
- Household-scoped recurring definitions are shared household resources: any active member may edit, disable, or delete them; personal recurring remains owner-only.
- Recurring create/activate after the month’s occurrence day has passed skips the current UTC month (FR-025; no mid-month catch-up for that first period).
- Recurring catch-up (FR-026) applies only where the definition was already active on the occurrence date; it does not contradict FR-025.
