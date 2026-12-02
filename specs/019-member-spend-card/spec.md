# Feature Specification: Spend by Member

**Feature Branch**: `019-member-spend-card`

**Created**: 2026-12-02

**Status**: Draft

**Input**: User description: "as household member i want to see how much was spend by whom. this should be located in a new card on the household view."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See How Much Each Person Spent (Priority: P1)

A signed-in household member opens the household view (the household dashboard they already use for that household). On that page, a new card titled **Spent by member** shows how much was spent by each person for the month already selected. Each line names a person and shows one exact total. The member can answer "who spent how much?" without adding up the transaction list.

**Why this priority**: The household view already shows overall cashflow, spending by category, who owes whom, and the transaction list. It does not answer, in one place, how much household spending belongs to each person. That card is the feature.

**Independent Test**: With two members and known household expenses in one month, open the household view as either member and read each person's total from the Spent by member card without using the transaction list.

**Acceptance Scenarios**:

1. **Given** an active member of a household that has household expenses in the selected month, **When** they open that household's view, **Then** they see a new card titled "Spent by member" on that view.
2. **Given** household expenses that belong to several members, **When** any active member views the card, **Then** each of those people is named with the exact total of the household expenses that belong to them for that month.
3. **Given** two active members viewing the same household and month, **When** they compare the card, **Then** they see the same people and the same amounts.
4. **Given** a household expense that one member recorded for another member (the spending belongs to the other person), **When** the card is shown, **Then** the full amount counts toward the person the spending belongs to, and not toward the person who recorded it.
5. **Given** the card, **When** the member reads it, **Then** the amounts are spending only. Household income is not included in any person's total.
6. **Given** the household view, **When** the member looks at the page, **Then** the Spent by member card sits after the expenses-by-category overview and before who-owes-whom. The cashflow diagrams stay in their current order, and the transaction list stays last.
7. **Given** people with different totals, **When** the member reads the card, **Then** the largest total is first. People with the same total appear in a stable name order, using email only when the shown names match.

---

### User Story 2 - Count Only This Household's Spending for This Month (Priority: P1)

The card stays aligned with the household and month the member is looking at. It counts the same household expenses that already make up that month's household expense total, and it credits each expense in full to the person it belongs to. Personal spending, other households, income, transfers, and settlement payments stay off the card. Who-owes-whom is a different question and is not replaced: a shared expense still shows as spent by the person it belongs to, not split into what each person owes.

**Why this priority**: A card that used split shares, or that mixed in personal spending, would answer the wrong question and could not be trusted next to the household expense total.

**Independent Test**: In one month, record a household expense, a personal-only expense for the same member, a household income, a transfer, a settlement payment, and an expense tagged to a second household. Open the first household's view and confirm the card equals that household's expense total and ignores the rest. Repeat with a household expense split evenly between two members and confirm the person it belongs to is credited the full amount.

**Acceptance Scenarios**:

1. **Given** a member who also has personal-only expenses in the same month, **When** they view the card, **Then** those personal-only expenses are not part of anyone's total.
2. **Given** the member belongs to two households that both have expenses in the month, **When** they view one household, **Then** the card contains only that household's expenses.
3. **Given** household income, a transfer between a member's own accounts, or a settlement payment in that month, **When** they view the card, **Then** those amounts are not part of anyone's total.
4. **Given** a household expense of 100 that belongs to one member and is split evenly with another member, **When** they view the card, **Then** the person the expense belongs to shows the full 100 from that expense, and the other member does not gain 50 from it.
5. **Given** known household expenses for the selected month, **When** a member adds up the card, **Then** the people's amounts and the total shown on the card both equal that household view's expense total for the month.
6. **Given** the member changes the selected month, or switches to another household they belong to, **When** the view updates, **Then** the card shows only that household and that month, with no amounts left over from the previous one.
7. **Given** the selected month has no household expenses, **When** they view the card, **Then** the card is still there, each current member is listed at zero, the total is zero, and nobody else is listed.
8. **Given** a household expense that was included on the card, **When** it is changed or removed and the member views that household and month again, **Then** the person's amount and the card total match the updated household expense total, and who-owes-whom still follows its existing rules.

---

### Edge Cases

- A current member who spent nothing in the selected month still appears, at zero.
- A former member appears only when a household expense included on the card for that month belongs to them. A former member with nothing included is absent. The former member cannot open the household view.
- A pending invitee does not appear, and cannot open the household view.
- A person who was never a member cannot open the card.
- Voided or deleted household expenses are not included. After one is removed, that person's total no longer contains it, and the card still matches the household expense total.
- Several household expenses that belong to the same person add up to one line for that person.
- A household with one current member shows that one person and their total.
- An expense amount of zero, if such a household expense exists, is included as zero and does not move the total.
- When two people have the same total, their lines stay in a stable order by the name shown. If those names are the same, the email already used to tell members apart breaks the tie. The larger total is always above the smaller one.
- A missing display name falls back to email, the same way the household roster does, so the card never shows an opaque identifier.
- A month that has household income but no household expenses lists each current member at zero and does not add the income.
- Switching household or month while the previous card was on screen replaces it. Amounts from the previous scope do not linger.
- Adding, changing, or removing a household expense updates the card for that household and month so it still matches the household expense total. Who-owes-whom, split shares, and settlement results stay on their existing rules.
- Two members looking at the same household and month always see the same card, including zeros.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: An active member MUST see a card titled "Spent by member" on the household view, after the expenses-by-category overview and before who-owes-whom. The card MUST NOT sit between the cashflow diagrams. The transaction list MUST remain the last section.
- **FR-002**: The card MUST show how much household spending belongs to each included person for the month already selected on that household view.
- **FR-003**: Each included person MUST be shown with a recognizable name and one exact total in the household currency.
- **FR-004**: A person's total MUST be the sum of the household expenses, for that household and month, that belong to that person. The person who recorded an expense, or last changed it, MUST NOT receive the amount unless the spending also belongs to them.
- **FR-005**: Each included expense MUST count in full toward the person it belongs to. The card MUST NOT replace that amount with anyone's share after the household split.
- **FR-006**: Every active member MUST see the same people and the same amounts for the same household and month.
- **FR-007**: The card MUST include every current member of the household, including a current member whose total is zero.
- **FR-008**: The card MUST include a former member only when at least one included household expense for that month belongs to them. A former member with an included total of zero MUST NOT appear.
- **FR-009**: Pending invitees MUST NOT appear on the card.
- **FR-010**: The card MUST omit household income and personal income.
- **FR-011**: The card MUST omit expenses that are not assigned to this household, including a member's personal-only expenses.
- **FR-012**: The card MUST omit expenses assigned to any other household.
- **FR-013**: The card MUST omit transfers between a member's own accounts and settlement payments.
- **FR-014**: Voided or deleted household expenses MUST NOT be included.
- **FR-015**: Changing the selected month MUST show only that month. Switching to another household the member belongs to MUST show only that household's card for its selected month.
- **FR-016**: Lines MUST be ordered by amount spent, largest first. Equal amounts MUST be ordered by the recognizable name shown, and by email when those names match, so the order does not change between views.
- **FR-017**: The card MUST show a total equal to the sum of the people's amounts.
- **FR-018**: When the selected month has no included household expenses, the card MUST still appear, list each current member at zero, show a zero total, and include no one else.
- **FR-019**: After a household expense is added, changed, or removed, a member viewing that household and month MUST see totals that include the change. The card MUST NOT keep showing the previous household or month after the member switches.
- **FR-020**: This feature MUST NOT change who-owes-whom, split shares, settlement results, or which expenses make up the household expense total.
- **FR-021**: The card MUST NOT list individual expenses. The existing household transaction list remains the place for those rows.

### Security Requirements *(mandatory when feature touches auth, sessions, or expense data)*

- **SR-001**: Only an authenticated active member of the household may view its Spent by member card.
- **SR-002**: A user who is not an active member MUST be denied the card, including after they leave, are removed, or still have only a pending invite.
- **SR-003**: The card MUST NOT reveal another member's personal-only expenses, other households' expenses, account names, or account activity. It MAY show the names (and email, when that is how members already tell each other apart) of people included under FR-007 and FR-008.

### Calculation Requirements *(mandatory when feature involves amounts, totals, balances, or conversions)*

- **CR-001**: Each person's amount MUST equal the exact sum of the included household expense amounts that belong to them, in the household currency, with no currency conversion and no further rounding.
- **CR-002**: The sum of the people's amounts MUST equal the total shown on the card, and both MUST equal that household view's expense total for the selected month.
- **CR-003**: Split shares MUST NOT change the card. An included expense of 100 that belongs to one member and is split with others still contributes 100 to that member and nothing to the others.
- **CR-004**: Viewing or refreshing the card MUST NOT change stored amounts, split shares, or settlement results.

### Key Entities

- **Household expense**: An expense already assigned to one household. It has an exact amount, the household currency, the month it applies to, and the member the spending belongs to. Someone else may have recorded it.
- **Spend-by-member line**: One person on the card, with the name members use to recognize them and the total of included household expenses that belong to them for the selected month.
- **Household member**: A current member, who always appears on the card, or a former member, who appears only when included spending in that month belongs to them.
- **Viewer**: The signed-in person opening the household view. They see the card only while they are an active member of that household.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On first view of a household that has spending in the selected month, a member can see how much each included person spent, including who spent nothing, without opening another page or adding up the transaction list.
- **SC-002**: In acceptance checks, 100% of that household's included expenses for the selected month are reflected in exactly one person's amount, and 100% of personal-only expenses, other-household expenses, income, transfers, and settlement payments are absent from every amount.
- **SC-003**: In 100% of sampled household months, the sum of the people's amounts equals the total on the card and equals the household expense total for that month, exactly.
- **SC-004**: In 100% of sampled household expenses that are shared by a split, the person the expense belongs to is credited the full expense amount on the card.
- **SC-005**: In acceptance checks, every active member sees the same card for the same household and month, and a non-member cannot view it, including a former member and a pending invitee.
- **SC-006**: In 100% of sampled months, a member can name the highest spender from the order of the card alone, and every current member is present even when their amount is zero.

## Assumptions

- "How much was spent by whom" means the household expenses that belong to each person (the person the spending belongs to), summed for the month already selected on the household view. It does not mean each person's share after the split. Who-owes-whom remains the place for what people owe each other.
- The card uses the month control already on the household view. It does not add a second month control, a custom date range, or a multi-month trend.
- The card is placed after expenses by category and before who-owes-whom so spending-by-person sits next to settlement without moving the cashflow diagrams or the transaction list.
- The expenses included are the same household expenses that already make up the household expense total for that month. Income is out of scope. Transfers and settlement payments stay off this card.
- Current members are listed even at zero so the household can see who spent nothing. Former members are listed only when they still have included spending in that month. Pending invitees are not spenders.
- Amounts stay in the household currency. This feature does not convert currencies.
- The card is a summary only. It does not list individual expenses, add categories per person, or change who may edit an expense.
- Names follow the household roster: a display name when members have one, otherwise email. The card does not invent a separate identity.
- No new notification is sent when a member views the card.
