# Feature Specification: Edit Posted Recurring Transactions

**Feature Branch**: `020-edit-recurring-transactions`

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "as a user i want to be able to edit recurring transactions after they are created"

## Clarifications

### Session 2026-12-05

- Q: What does one save change? → A: Only this posted transaction. The rule and every other month stay unchanged.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Correct One Posted Recurring Income or Expense (Priority: P1)

A signed-in user finds a transaction that a recurring rule already posted (rent, a subscription, salary, or a household bill) and corrects that posting. They can change the same details they could change on an income or expense they entered by hand in the edit dialog: title, description, amount, account, category, date, and, when it is shared with a household, the household tag. The split on that posting stays as it was. Saving updates that one posting. The recurring rule, earlier months, and later months stay as they were. The edit tells the user that this save applies only to this posting.

**Why this priority**: A posted month is often wrong even when the rule is right (a prorated bill, a fee, a typo). Users need to fix the ledger entry they are looking at without rewriting the series or recreating the rule.

**Independent Test**: Post one recurring expense, change its amount and title from the transaction list, and confirm the list and that month's totals show the new values while the rule and every other month still show the old values.

**Acceptance Scenarios**:

1. **Given** a posted recurring expense, **When** an authorized user edits the amount and title and saves, **Then** the transaction list shows the new amount and title.
2. **Given** that same save, **When** the user looks at the recurring rule and at any other posted month from that rule, **Then** those still show the values they had before the save.
3. **Given** the edit screen for a posted recurring income or expense, **When** it opens, **Then** it states that the save applies only to this posting, and that the recurring rule and other months stay unchanged.
4. **Given** a posted recurring expense of 100 in a month whose expense total includes that 100, **When** the user changes it to 80 and saves, **Then** that month's expense total is lower by exactly 20, and no other month's total changes.
5. **Given** a posted recurring income, **When** the user changes its category, account, description, or date and saves, **Then** the posting shows those new details, and its kind stays income.
6. **Given** a posted recurring household expense, **When** an authorized user changes the amount or the household tag and saves, **Then** the posting updates, the person it belongs to stays the same, the split on that posting stays as it was, and household totals for the affected month match the updated posting.
7. **Given** a posted recurring household expense in a month the household has already settled, **When** an authorized user changes its amount and saves, **Then** that settled month is out of date until the household settles it again, and a personal-only posting does not change any household settlement.
8. **Given** a user who is not allowed to edit that posting, **When** they try to save a change, **Then** they are denied and the posting is unchanged.
9. **Given** a posted recurring expense, **When** the user tries to change its kind, its currency, or which person it belongs to, **Then** the save is rejected and the posting is unchanged.
10. **Given** a posted recurring expense, **When** the user tries to save an amount of zero, a blank title, an archived account, or an archived category, **Then** the save is rejected with the validation message already used for that mistake on a hand-entered expense, and the posting is unchanged.
11. **Given** a posted recurring expense that has already been removed, **When** the user tries to edit it, **Then** the edit is unavailable.

---

### User Story 2 - Correct One Posted Recurring Transfer (Priority: P1)

A signed-in user finds a transfer that a recurring rule already posted between two of their own accounts and corrects that posting. They can change the title, description, amount, source account, destination account, and date. The transfer still moves money between those accounts and still stays out of income and expense totals. Both account balances follow the corrected transfer exactly.

**Why this priority**: Recurring transfers are posted transactions too. A wrong amount or wrong account on the posted month should be correctable without deleting the rule or leaving the two account balances out of step.

**Independent Test**: Post one recurring transfer of 50 from Checking to Savings, change it to 30 into a different savings account the user owns, and confirm Checking is 20 higher than before the edit, the new destination is 30 higher than before the edit, the old destination no longer includes the 50, and income and expense totals are unchanged.

**Acceptance Scenarios**:

1. **Given** a posted recurring transfer of 50 from Checking to Savings, **When** the owner changes the amount to 30 and saves, **Then** the list shows 30, Checking's balance is exactly 20 higher than before the save, and Savings' balance is exactly 20 lower than before the save.
2. **Given** a posted recurring transfer, **When** the owner changes the destination to another active account they own in the same currency and saves, **Then** the original destination no longer includes that transfer and the new destination includes the full amount.
3. **Given** a posted recurring transfer, **When** the user views income and expense totals for that month, **Then** the transfer is still excluded from both totals.
4. **Given** a posted recurring transfer, **When** someone other than the owner tries to edit it, **Then** the change is denied and both balances stay as they were.
5. **Given** the edit screen for a posted recurring transfer, **When** it opens, **Then** it states that the save applies only to this posting.
6. **Given** a posted recurring transfer, **When** the owner tries to save the same account as both source and destination, two accounts in different currencies, or an account they do not own, **Then** the save is rejected with the validation message already used for that mistake on a hand-entered transfer, and both balances stay as they were.

---

### User Story 3 - Keep the Correction After the Next Automatic Posting (Priority: P2)

After the user corrects a posted recurring transaction, the next time recurring rules post what is due, that correction remains. The rule does not post a second transaction for the month it already posted, including when the user moved the corrected posting to a different date.

**Why this priority**: A correction that disappears on the next automatic posting, or that is joined by a duplicate, is not a correction.

**Independent Test**: Correct a posted recurring expense, then run the next automatic posting while that rule is still active and due for a later month. The corrected posting is unchanged, the later month is posted from the rule, and the corrected month does not gain a second posting.

**Acceptance Scenarios**:

1. **Given** a corrected posted recurring expense, **When** automatic posting next runs for that still-active rule, **Then** the corrected amount and title are still the ones on that posting.
2. **Given** a rule that already posted March, **When** the user moves that posting's date into April and automatic posting later runs for April, **Then** March does not gain a new posting from that rule, and April contains the moved posting plus April's own scheduled posting if April is due.
3. **Given** a rule that is paused or deleted after it has posted a transaction, **When** the user edits that posted transaction, **Then** the edit still saves.
4. **Given** the user corrects a posted month and later edits the recurring rule, **When** they view the corrected posting, **Then** it still shows the correction, and only future postings use the updated rule.

---

### Edge Cases

- Saving without changing any detail succeeds and leaves the rule and other months unchanged.
- A blank or whitespace-only description is stored as no description.
- An amount of zero or less is rejected, and the posting stays as it was.
- A missing title is rejected, and the posting stays as it was.
- An archived account or category is rejected with the validation message already used for that mistake on a hand-entered transaction, and the posting stays as it was.
- A transfer whose source and destination are the same account, or whose accounts use different currencies, is rejected, and both balances stay as they were.
- A transfer account that belongs to someone else is rejected.
- Moving the date into another month moves the whole amount once: the old month no longer includes it, and the new month includes it once. The old month does not receive a replacement automatic posting.
- Moving a household posting across a settled month follows the same settlement update rules as editing a hand-entered household transaction: each affected settled month is treated as out of date until the household settles it again.
- A posting that has already been removed cannot be edited.
- Changing income into expense, expense into transfer, or any other kind change is rejected.
- The currency of the posting cannot be changed.
- The person a household posting belongs to cannot be changed on that posting.
- A very large allowed amount is stored exactly, with no rounding.
- Two household members: the member who may already edit that household transaction can save; the member who may not is denied, and the posting is unchanged.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: An authorized user MUST be able to edit a recurring income or expense after it has been posted.
- **FR-002**: That edit MUST change only the posting being saved. The recurring rule, earlier posted months, and later posted months MUST remain as they were before the save.
- **FR-003**: For a posted recurring income or expense, the user MUST be able to change the same details they can already change in the edit dialog for a hand-entered income or expense: title, description, amount, account, category, date, and, when it is shared with a household, the household tag. A save that does not include a split MUST leave the split on that posting unchanged.
- **FR-004**: The user MUST NOT be able to change the kind (income, expense, or transfer) or the currency of a posted recurring transaction, and MUST NOT be able to change which person a household posting belongs to.
- **FR-005**: The edit experience MUST state, before the user saves, that the change applies only to this posting and that the recurring rule and other months stay unchanged.
- **FR-006**: After a successful edit, the transaction list and every total that includes that posting MUST show the saved details. A month the posting was moved out of MUST no longer include its amount.
- **FR-007**: The next automatic posting MUST leave a corrected posting as the user saved it, and MUST NOT add another posting from that rule for a month the rule has already posted, including when the user changed the posting's date.
- **FR-008**: An authorized user MUST be able to edit a recurring transfer after it has been posted, including title, description, amount, source account, destination account, and date.
- **FR-009**: A corrected recurring transfer MUST remain a transfer: it moves the saved amount from the saved source account to the saved destination account, and it stays out of income and expense totals.
- **FR-010**: Invalid edits MUST be rejected with the validation or conflict message already used for that same mistake on a hand-entered transaction, and MUST leave the posting unchanged. This includes a missing title, an amount that is not greater than zero, an archived account, an archived category, a currency mismatch, a transfer whose source and destination are the same, and a transfer account the owner does not own.
- **FR-011**: Pausing or deleting the recurring rule MUST NOT prevent editing a transaction that rule has already posted.
- **FR-012**: A posted recurring transaction that has already been removed MUST NOT be editable.
- **FR-013**: Editing a household recurring income or expense MUST follow the same settlement behavior as editing a hand-entered household transaction. A settled household month affected by the edit becomes out of date until the household settles it again. A personal-only posting MUST leave household settlements unchanged.
- **FR-014**: This records the save scope already required by FR-002 and confirmed in Clarifications. This save changes only the posted transaction being edited. It leaves the recurring rule, later months, and every other posted month unchanged. Changing later months remains a separate edit of the recurring rule, and that rule edit still applies only to future postings.

### Security Requirements *(mandatory when feature touches auth, sessions, or expense data)*

- **SR-001**: Only a signed-in user who may already edit that posting may edit it. A personal recurring income, expense, or transfer may be edited only by its owner. A household recurring income or expense may be edited only by the people who may already edit that same household transaction when it was entered by hand.
- **SR-002**: A denied edit MUST leave the posting unchanged, including its amount, accounts, date, title, and description.
- **SR-003**: A recurring transfer edit MUST only use accounts owned by the transfer's owner.

### Calculation Requirements *(mandatory when feature involves amounts, totals, balances, or conversions)*

- **CR-001**: Edited amounts MUST be exact in the posting's currency, down to that currency's smallest unit, with no rounding. A month total that includes the posting MUST change by exactly the difference between the previous amount and the saved amount.
- **CR-002**: After a recurring transfer edit, the source account balance MUST differ from its pre-edit balance by exactly the change in the transfer (old amount leaving that account, new amount leaving the saved source). The destination account balance MUST differ by the opposite exact change. Across the source and destination, that transfer MUST still net to zero.
- **CR-003**: Moving a posting to another month MUST count its full amount in the new month and MUST NOT leave that amount in the old month. A transfer MUST stay excluded from income and expense totals in both months.

### Key Entities

- **Posted recurring transaction**: An income, expense, or transfer already created from a recurring rule for a scheduled month. This feature edits that posting.
- **Recurring rule**: The monthly instruction (amount, accounts, category, day, and active state). This feature does not change it.
- **Scheduled month**: The month the rule already posted. It stays "already posted" after an edit so a later automatic run does not post that month again, even if the user changes the posting's date.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In acceptance checks, an authorized user corrects the amount and title of a posted recurring expense in one save, and the transaction list shows the new values immediately afterward.
- **SC-002**: In those checks, 100% of recurring rules and 100% of other posted months keep the amount and title they had before the save.
- **SC-003**: After the next automatic posting, 100% of corrected samples still show the saved amount, and 0% of those samples gain a duplicate posting for the month the rule had already posted.
- **SC-004**: In acceptance checks, correcting a posted recurring transfer's amount changes each affected account balance by exactly that difference, and the month's income and expense totals stay the same.
- **SC-005**: 100% of sampled month totals that include an edited recurring income or expense equal an independent sum of the transactions included in that total.
- **SC-006**: 100% of unauthorized edit attempts leave the posting unchanged.

## Assumptions

- "Recurring transaction" in this feature means a transaction the recurring rule has already posted. Editing the rule on the recurring settings screen already exists and still changes only future postings.
- One save changes only the posted transaction being edited. The recurring rule and every other month stay unchanged. There is no save-time choice to include future months or already posted months.
- Income and expense edits use the same details, permission, and household settlement behavior as editing a transaction the user entered by hand.
- The edit dialog does not change the split. A save that omits the split leaves it as it was. A caller that already sends a split on an income or expense keeps today's patch behavior.
- Hand-entered transfers that did not come from a recurring rule stay on their current behavior.
- Removing a posted recurring transaction is unchanged. If removal clears the "already posted" mark and the rule is still due for that month, a later automatic posting may create a replacement.
- Title and description length follow the limits already used for hand-entered transactions.
- Amounts must be greater than zero, in the posting's existing currency.
- Recurring rules remain monthly. This feature does not add new schedules.
- Who a household posting belongs to is fixed on that posting. Changing who future household postings belong to remains a rule edit.

## Dependencies

- Existing recurring rules and their monthly automatic posting.
- Personal and household transaction lists, where the user already opens a posting to edit it.
- Existing permission to edit a hand-entered household transaction, and the existing behavior that marks an affected settled month out of date.
- Existing account balance rules for transfers.
