# Feature Specification: Household Expense and Income List

**Feature Branch**: `018-household-expense-list`

**Created**: 2026-09-27

**Status**: Draft

**Input**: User description: "lets look at the household dashboard. at the moment, there is no chance of seeing the details of expenses / incomes per household. please lets work on a list of household expenses, similar to the personal page. but, of course, on the household page only the expenses / incomes matching the household should be listed. each person should be able to see _all_ payments / incomes from all members of the household"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See This Household's Incomes and Expenses (Priority: P1)

A signed-in household member opens a household dashboard. Below the existing overview (cashflow diagrams and who-owes-whom), they see a transaction list for the month already selected on that page. The list works like the personal dashboard's transaction list: one row per transaction, with a title, whether it is an income or an expense, the date the money applies, and a signed amount.

The rows are only this household's incomes and expenses. Every active member sees every such row, including payments and incomes that belong to other members. A member can tell who the money belongs to without leaving the page.

**Why this priority**: The household dashboard already summarizes shared cashflow, but members cannot see the underlying payments. The list is the reason for this feature.

**Independent Test**: With two members and known household incomes and expenses in one month, open the household dashboard as either member and confirm every matching row is listed with the correct member, kind, date, and amount.

**Acceptance Scenarios**:

1. **Given** an active member of a household that has household incomes and expenses in the selected month, **When** they open that household's dashboard, **Then** they see a transaction list for that month below the existing overview.
2. **Given** household incomes and expenses that belong to several members, **When** any active member views the list, **Then** every one of those incomes and expenses appears, including rows that belong to other members.
3. **Given** a listed row, **When** the member reads it, **Then** they can see its title, whether it is an income or an expense, the date the money applies, the exact signed amount in the household currency, and which member the money belongs to.
4. **Given** a household expense or income that another member recorded or last changed, **When** it appears in the list, **Then** the row names that person the same way the personal dashboard list does.
5. **Given** two active members viewing the same household and month, **When** they compare lists, **Then** they see the same set of rows.
6. **Given** several household incomes and expenses in the selected month, **When** a member views the list, **Then** every matching row is present.
7. **Given** household rows on different dates, and two rows on the same date, **When** a member views the list, **Then** the later date appears first, and the two same-date rows appear with the more recently recorded one first.

---

### User Story 2 - Keep the List Inside This Household and Month (Priority: P1)

The list stays aligned with the household dashboard the member is looking at. Changing the month, or switching to another household, replaces the rows with that month and that household only. Personal-only transactions, other households, transfers between a member's own accounts, and settlement entries stay off this list.

**Why this priority**: A shared list that leaked personal spending, or mixed two households, would be worse than no list. Scope is part of the feature, not a follow-up.

**Independent Test**: Seed one month with a household expense, a personal-only expense for the same member, a transfer, a settlement entry, and an expense tagged to a second household. Open the first household's dashboard and confirm only the first household's income and expense rows appear. Change the month and switch households and confirm the rows follow.

**Acceptance Scenarios**:

1. **Given** a member who also has personal-only incomes or expenses in the same month, **When** they view the household list, **Then** those personal-only rows are absent.
2. **Given** the member belongs to two households that both have transactions in the month, **When** they view one household's dashboard, **Then** the list contains only that household's incomes and expenses.
3. **Given** a transfer between a member's own accounts, or a settlement entry on a personal list, **When** they view the household list for that month, **Then** those rows are absent.
4. **Given** the member changes the dashboard month, **When** the page updates, **Then** the list shows that month's household incomes and expenses only.
5. **Given** the member switches to another household they belong to, **When** that dashboard opens, **Then** the list shows that household's incomes and expenses for its selected month.
6. **Given** the selected month has no household incomes or expenses, **When** they view the list, **Then** they see a clear empty state for that month and no rows from other months.

---

### User Story 3 - Change a Listed Row Only When Already Allowed (Priority: P2)

From the household list, a member can edit or remove a row when they are already allowed to change that income or expense. The list does not create new permission to change someone else's money, and it does not take away permission that already exists. A row they may not change stays visible.

**Why this priority**: Seeing the payments is the goal. Editing is useful because the personal list already offers it, and household expenses can already be changed by co-members under today's rules. It can ship after the list itself.

**Independent Test**: As a member who may already edit a household expense, change it from the household list and confirm the updated row. As a member who may not change a particular row, confirm the row is still visible and the transaction is unchanged after any denied attempt.

**Acceptance Scenarios**:

1. **Given** a listed income or expense the viewer is already allowed to edit or remove, **When** they use the list, **Then** they can open that action the same way they can from the personal dashboard list.
2. **Given** they save an allowed edit, **When** the list reloads, **Then** the row shows the updated details and the exact new amount.
3. **Given** a listed row the viewer is not allowed to change, **When** they view the list, **Then** the row remains visible and an attempted change leaves the transaction unchanged.
4. **Given** an active co-member who may already edit another member's household expense, **When** they do so from this list, **Then** the result matches the edit rules that already apply outside this list.

---

### Edge Cases

- A household month with only incomes, or only expenses, lists those rows and leaves the other kind empty.
- A former member's household income or expense from a month they belonged still appears for current members, with that person named on the row. The former member can no longer open the household dashboard.
- A member who leaves or is removed loses access to the list on their next view. They do not keep a copy of other members' rows.
- Voided or deleted household incomes and expenses do not appear.
- Two rows on the same date appear newest-recorded first, after ordering by the date the money applies (newest first), matching the personal list.
- A month with many matching rows still shows all of them. The list does not drop rows to stay short.
- Amounts of zero, if such a household income or expense exists, appear with that exact amount.
- Switching household or month while the previous list was on screen replaces it with the new scope. Rows from the previous scope do not linger.
- A person who was never a member, or whose invite is still pending, cannot open the list.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: An active member MUST see a transaction list on the household dashboard, below the existing cashflow diagrams and who-owes-whom section. The list MUST NOT sit between the cashflow diagrams.
- **FR-002**: The list MUST include every income and every expense assigned to that household whose date falls in the dashboard's selected month, no matter which member the money belongs to.
- **FR-003**: Every active member MUST see the same set of rows for the same household and month.
- **FR-004**: Each row MUST show the title, whether it is an income or an expense, the date the money applies, the exact signed amount in the household currency, and which member the money belongs to.
- **FR-005**: When someone other than that member recorded the row or last changed it, the list MUST name that person the same way the personal dashboard transaction list does.
- **FR-006**: The list MUST omit incomes and expenses that are not assigned to this household, including a member's personal-only transactions.
- **FR-007**: The list MUST omit incomes and expenses assigned to any other household.
- **FR-008**: The list MUST omit transfers between a member's own accounts and settlement entries. Those remain on personal transaction lists.
- **FR-009**: Changing the dashboard's selected month MUST show only that month. Switching to another household the member belongs to MUST show only that household's list for its selected month.
- **FR-010**: When the selected month has no matching household incomes or expenses, the list MUST show a clear empty state and no rows from other months.
- **FR-011**: Rows MUST be ordered newest first by the date the money applies. When two rows share that date, the one recorded more recently MUST come first, matching the personal dashboard list.
- **FR-012**: The list MUST show every matching row. It MUST NOT hide matching rows behind a silent limit.
- **FR-013**: Where the viewer is already allowed to edit or remove a listed income or expense, the list MUST offer that action in the same way as the personal dashboard list. Saving an allowed edit MUST update the row to the new details and exact amount.
- **FR-014**: This feature MUST leave existing edit and delete permissions unchanged. A row the viewer may not change MUST stay visible, and a denied change MUST leave the transaction as it was.

### Security Requirements *(mandatory when feature touches auth, sessions, or expense data)*

- **SR-001**: Only an authenticated active member of the household may view its transaction list.
- **SR-002**: A user who is not an active member MUST be denied the list, including after they leave, are removed, or still have only a pending invite.
- **SR-003**: The list MUST NOT reveal another member's personal-only transactions, other households' transactions, or account activity outside this household's incomes and expenses. It MAY show the member the money belongs to, and who recorded or last changed a household row, as required by FR-004 and FR-005.

### Calculation Requirements *(mandatory when feature involves amounts, totals, balances, or conversions)*

- **CR-001**: Each listed amount MUST equal the recorded amount of that income or expense, in the household currency, with no currency conversion and no further rounding.
- **CR-002**: For a household and month, the sum of listed income amounts MUST equal that household dashboard's income total, and the sum of listed expense amounts MUST equal that household dashboard's expense total.
- **CR-003**: Showing or refreshing the list MUST NOT change stored amounts, split shares, or settlement results.

### Key Entities

- **Household income or expense**: A transaction already assigned to one household. It has a title, a kind (income or expense), a date, an exact amount, the household currency, and the member the money belongs to. Someone else may have recorded it or last changed it.
- **Household member**: A person with an active membership, who can view the list, or a former member who can still be named on a historical household row.
- **Viewer**: The signed-in person opening the household dashboard. They see the list only while they are an active member of that household.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On first view of a household dashboard, a member can see every matching income and expense for the selected month, including who the money belongs to, without opening another page.
- **SC-002**: In acceptance checks, 100% of that household's incomes and expenses for the selected month appear in the list, and 100% of personal-only transactions, other-household transactions, transfers, and settlement entries are absent.
- **SC-003**: In acceptance checks, every active member sees the same rows for the same household and month.
- **SC-004**: In acceptance checks, a non-member cannot view the list, including a former member and a pending invitee.
- **SC-005**: In 100% of sampled household months, the listed income sum equals the household income total and the listed expense sum equals the household expense total, exactly.
- **SC-006**: In 100% of sampled rows, the displayed amount matches the recorded amount exactly.

## Assumptions

- "Matching the household" means incomes and expenses already assigned to that household — the same set the household cashflow overview uses. It does not mean every personal transaction of every member.
- The list uses the month control already on the household dashboard. It does not add a second month control.
- The list is the last section on the household dashboard, after who-owes-whom, so the existing diagram order and who-owes-whom placement stay as they are.
- Because every row on this list already belongs to the household, the personal list's "shared" marker is omitted here. Member, recorder, and last-editor labeling stays.
- Transfers and settlement entries stay on personal lists. This feature does not add them to the household list or change settlement math.
- Historical household incomes and expenses remain visible to current members after the person the money belongs to has left. The former member cannot open the list.
- Edit and delete from the list follow the permissions that already exist for that income or expense. This feature does not widen or narrow them.
- The list does not add a separate total. The household dashboard totals remain the source members compare against, and the rows must add up to those totals.
- Voided or deleted transactions stay off the list, consistent with the personal dashboard.
- No new notification is sent when a member views the list.
