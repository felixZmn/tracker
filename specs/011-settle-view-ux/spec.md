# Feature Specification: Household Settle View UX

**Feature Branch**: `011-settle-view-ux`

**Created**: 2026-08-15

**Status**: Draft

**Input**: User description: "change the way settlements are displayed in the Settle household view. make it more user friendly and intuitive. this includes feedback for the user when he klicks the settle button."

## Clarifications

### Session 2026-08-15

- Q: When is Re-settle offered? → A: Only when the month is **out of date**. A current settled month has no Re-settle action.
- Q: Does Settle household share the dashboard page month? → A: Yes. Same page month as dashboards; household “Settle month” opens that month; changing month on Settle updates the address.
- Q: How are the signed-in member’s rows worded? → A: Full household list; the viewer’s rows use **You** (“You owe Sam”, “Alex owes you”); other rows use names.
- Q: What does Re-settle confirmation list? → A: The **current live** obligations that will be recorded (not the previous recorded payments).
- Q: (analyze remediation) Square month vs empty month on Settle? → A: Success with no payments only if existing settle **accepts** a net-zero month. No household activity that the existing action **rejects** is a visible failure, not a fake success.
- Q: (analyze remediation) Plain-language status on which page? → A: **Settle household** only. Household dashboard who-owes-whom badges stay Live/Active/Stale.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Understand the month at a glance (Priority: P1)

A household member opens **Settle household** and immediately understands **which UTC month** they are looking at, **whether that month is already settled**, and **who should pay whom**—using people’s names and everyday wording. Rows that include the signed-in member say **You** (for example “You owe Sam €12.00” or “Alex owes you €12.00”); other rows use names. The page does not show internal status codes or unlabeled “Member → Member” lines. If the month is not settled yet, they still see the **same obligations** they would see on the household dashboard for that month, so Settle is a confirmation of a picture they already understand. If everyone is already square, that is stated plainly instead of an empty list.

**Why this priority**: The current Settle page is hard to interpret. Without a readable month picture, the Settle action is a leap of faith.

**Independent Test**: Open Settle household for a month with known pairwise amounts and named members; confirm names, amounts, and a plain-language status appear without a separate “Load” step. Open from the household dashboard with a non-current month selected and confirm Settle shows that month. Repeat for an unsettled month and a month where nobody owes anyone.

**Acceptance Scenarios**:

1. **Given** a household member opens Settle household with no month in the address, **When** the page loads, **Then** they see the current UTC calendar month by default and a clear month control (the same control pattern as dashboards—not a free-typed code they must invent).
2. **Given** they open Settle household from the household dashboard for a selected month (or with that month in the address), **When** the page loads, **Then** Settle household shows **that** month, not silently the current UTC month.
3. **Given** they change the month on Settle household, **When** the view updates, **Then** status and obligations for **that** month appear automatically (no separate Load action) and the page address updates the same way dashboard month changes do.
4. **Given** a month that has never been settled, **When** they view it, **Then** the page says the month is **not settled yet** and lists the live who-owes-whom obligations for that month (or that everyone is square).
5. **Given** a month with an up-to-date settlement, **When** they view it, **Then** the page says the month is **settled**, lists the recorded payments (payer name, recipient name, exact amount), and does **not** offer Re-settle.
6. **Given** a month that was settled and later marked stale because household activity changed, **When** they view it, **Then** the page says the recorded settlement is **out of date**, explains that household activity changed after it was settled, and still shows both the recorded payments and the current live obligations so they can see the difference.
7. **Given** obligations or recorded payments, **When** they are listed, **Then** rows that include the signed-in member use **You** for that person (“You owe …” / “… owes you”); other rows use member **display names**; wording is “owes” / payment language—not raw identifiers and not a fallback that makes two people look identical when names are known.
8. **Given** a month where nobody owes anyone, **When** they view it, **Then** they see a calm empty state (for example that everyone is square) rather than a blank or broken area.

---

### User Story 2 - Clear feedback when settling (Priority: P1)

When the member clicks **Settle**, the page immediately shows that work is in progress, prevents a second click, and then tells them whether it worked. Success names the month and restates the payments that were recorded. Failure explains the problem in plain language and leaves them able to try again. **Re-settle** appears only when the month is **out of date**; it is labeled as replacing the previous recorded payments and asks for confirmation first. Confirmation restates the **current live** obligations (what will be recorded), not the old payment list. A month that is settled and still up to date has no Re-settle action.

**Why this priority**: The request explicitly includes feedback on Settle. Today a click can appear to do nothing until a status line appears, and a double click or accidental re-settle is easy.

**Independent Test**: Settle a known month; confirm in-progress, success, and listed payments, and that Re-settle is then absent while the month stays current. Force a failure (for example not allowed, or a validation problem); confirm an error and that Settle can be used again. Open an out-of-date month; confirm Re-settle, a confirmation step, and then updated status.

**Acceptance Scenarios**:

1. **Given** the member clicks Settle for a month that is not yet settled, **When** the action starts, **Then** within 1 second the Settle control shows it is busy (for example “Settling…”) and cannot be clicked again until the outcome is known.
2. **Given** settling succeeds, **When** the page updates, **Then** they see a success confirmation that names the UTC month, the status becomes **settled**, and the recorded payments match what was just posted (same people and exact amounts as the preview they had accepted).
3. **Given** settling fails, **When** the page updates, **Then** they see a visible error in everyday language (not a blank page), the previous preview remains, and Settle is available again.
4. **Given** a success or error message is showing, **When** they change month or start another settle, **Then** stale success copy from the previous action does not remain as if it applied to the new month.
5. **Given** the month is **out of date**, **When** they look at the primary action, **Then** it is labeled **Re-settle** (not first-time Settle) and explains that this replaces the previous recorded payments.
6. **Given** they choose Re-settle, **When** they have not confirmed, **Then** no new settlement is recorded and the confirmation lists the **current live** obligations that will be posted (not the previous recorded payments); **When** they confirm, **Then** the same in-progress and success/error feedback as first-time Settle applies, and recorded payments match those live obligations.
7. **Given** the month is settled and still up to date, **When** they view the page, **Then** there is no Re-settle (or Settle) action.
8. **Given** the month is not settled and household activity exists but nets to zero (everyone is square) **and** the existing settle action accepts that month, **When** they settle, **Then** success confirms the month is settled with no payments to record (or an equivalent “nothing to transfer” success).
9. **Given** the month is not settled and the existing settle action **rejects** it (no household activity to settle), **When** they settle, **Then** they see a visible failure (same as any other rejected settle), the month stays not settled, and they can try again. This is not treated as a successful empty settlement.

---

### User Story 3 - Copy and actions match the rest of household (Priority: P2)

The Settle page uses the same household names, month wording, and who-owes-whom **amounts** as the household dashboard. On Settle, rows involving the signed-in member use **You**; other rows use the same display names as the dashboard. A short explanation states what Settle **does** (records those payments on each member’s default account for that UTC month). Technical jargon (“pairwise obligations”, raw status tokens such as `stale` / `active`) is not shown **on Settle household**. The household dashboard who-owes-whom widget is unchanged (including Live/Active/Stale badges).

**Why this priority**: Intuitive display includes language, not only layout. Aligning with the dashboard reduces “two different apps” confusion.

**Independent Test**: Side-by-side a household dashboard month and Settle household for the same month; **amounts** match; Settle page intro is understandable to a non-developer. Dashboard who-owes-whom badges may still use Live/Active/Stale; Settle household uses Not settled yet / Settled / Out of date.

**Acceptance Scenarios**:

1. **Given** the same household and UTC month on the household dashboard and on Settle household, **When** comparing live obligations, **Then** payer, recipient, and amounts match exactly (Settle may say **You** where the dashboard uses the viewer’s name).
2. **Given** the Settle page header and helper text, **When** a household member reads them, **Then** they can tell that settling records the listed payments for that month on members’ default accounts—without needing developer vocabulary.
3. **Given** any settlement status **on Settle household**, **When** it is shown, **Then** the visible label is plain language (**not settled yet** / **settled** / **out of date**) rather than internal tokens. This requirement does **not** change household dashboard who-owes-whom badges.

---

### Edge Cases

- Member display name missing: show a stable, distinguishable fallback (not the same word for every unnamed person).
- Rapid month changes while a settle is in progress: in-progress state stays tied to the month being settled; success/error must not be applied to a different month.
- Double activation of Settle (keyboard or repeated clicks): at most one settle attempt is in flight.
- User dismisses or cancels the re-settle confirmation: month and recorded payments stay as they were. The confirmation listed live obligations only; canceling does not post them.
- Month is settled and still up to date: no Settle or Re-settle control is shown.
- Non-member or signed-out visitor: they cannot see another household’s settle view or settle it.
- Household with a single member: empty/square state; Settle is offered when not settled; outcome follows existing settle rules (success if accepted, error if rejected).
- Very long member names: lines remain readable (names and amounts both visible, not clipped into “Member”).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Settle household MUST show, for the selected UTC month, a plain-language settlement status: **not settled yet**, **settled**, or **out of date** (household activity changed after the last settlement).
- **FR-002**: Settle household MUST list the full set of obligations and recorded payments. Rows that include the signed-in member MUST use **You** for that person (“You owe {name}” / “{name} owes you”); other rows MUST use “{payer name} owes {recipient name}” (or equivalent payment wording). Amounts MUST be exact and in the household currency; names MUST be the same labels used elsewhere in that household.
- **FR-003**: Settle household MUST use the same page month as personal and household dashboards (`?month=`). Default is the current UTC calendar month when none is provided. Changing month MUST refresh status and lists without a separate Load action and MUST update the address the same way dashboards do. A household dashboard “Settle month” (or equivalent) link MUST open Settle household for the dashboard’s selected month.
- **FR-004**: For a month that is not settled, the page MUST show the live who-owes-whom picture for that month (same rules and amounts as the household dashboard for that month).
- **FR-005**: For a settled or out-of-date month, the page MUST show the **recorded** payments from that settlement; when out of date, it MUST also show the **current live** obligations so the member can see why a re-settle is offered.
- **FR-006**: The primary action MUST be **Settle** when the month is not settled, **Re-settle** when it is **out of date**, and **absent** when it is settled and still up to date. Re-settle MUST require an explicit confirmation before anything is recorded. That confirmation MUST list the **current live** obligations that will be recorded (same people and amounts as the live list on the page), not the previous recorded payments.
- **FR-007**: After the member activates Settle or confirms Re-settle, the page MUST show an in-progress state within 1 second and MUST ignore further Settle/Re-settle activations until that attempt finishes.
- **FR-008**: On success, the page MUST show a confirmation that names the month and reflects the new **settled** status and recorded payments. On failure, the page MUST show a visible error and restore the ability to settle. Success MUST occur only when the existing settle action accepts the month. A month with **no household activity** that the existing action rejects MUST be shown as failure, not as a successful zero-payment settlement. A month with activity that nets to zero MAY succeed with no transfers if the existing action already records that.
- **FR-009**: Success and error messages MUST apply only to the month and attempt they belong to (changing month or starting a new attempt clears or replaces prior feedback).
- **FR-010**: This feature MUST NOT change how settlement amounts are calculated, which accounts receive settlement payments, or when a settlement becomes out of date. Display and interaction only.
- **FR-011**: The Settle page MUST NOT require members to type a raw `YYYY-MM` string as the only way to pick a month.
- **FR-012**: Empty and square months MUST have an explicit empty state, not a silent blank list.
- **FR-013**: A successful Re-settle MUST record payments that match the live who-owes-whom picture shown at confirmation time (existing settlement rules; this feature does not change the formula).

### Security Requirements

- **SR-001**: Only a signed-in **member** of the household MAY view Settle household for that household or record a settlement / re-settlement for it.
- **SR-002**: A non-member (including another signed-in user) MUST be denied access to that household’s settle view and MUST NOT be able to settle it.
- **SR-003**: Error messages shown on Settle household MUST be generic (for example the existing settle validation text, or “Could not settle this month”). They MUST NOT expose other members’ credentials, session details, or data from households the viewer does not belong to.

### Calculation Requirements

- **CR-001**: Every amount shown on Settle household MUST be the exact household-currency amount already produced by existing settlement / who-owes-whom rules (no new rounding, no approximate display math).
- **CR-002**: Live obligations on Settle household for a UTC month MUST match the household dashboard who-owes-whom **people and amounts** for the same household and month (wording may use **You** for the signed-in member). (Same match as FR-004; this CR is the exactness rule.)
- **CR-003**: After a successful settle or re-settle, recorded payment amounts shown on the page MUST match the payments that were actually recorded for that month (sum of listed payments equals the settlement total for that month under existing rules). (Re-settle live-picture rule is FR-013; this CR is the exactness rule.)

### Key Entities

- **Household month**: A UTC calendar month (`YYYY-MM`) in a household, the same period used for household dashboard and existing settlement.
- **Live obligation**: Who currently owes whom for that month from household activity and effective splits, whether or not a settlement has been recorded.
- **Recorded settlement**: The last formal settle/re-settle for that month, with status settled or out of date, and the payment list that was posted to members’ default accounts.
- **Member display name**: The name other members already see for a person in that household.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A household member who has used the household dashboard can, on first visit to Settle household, identify the selected month, whether it is settled, and who owes whom **without** using a separate Load action—in under 30 seconds.
- **SC-002**: After clicking Settle (or confirming Re-settle), the member always sees either an in-progress indication within 1 second, then a success confirmation, or a visible error; a click never appears to do nothing. Automated tests prove busy/in-flight and success/error states; the one-second bound is a manual smoke check, not a unit timer.
- **SC-003**: 100% of sampled Settle household amounts match the corresponding household dashboard who-owes-whom (live) or recorded settlement payments (after settle) for the same household and month.
- **SC-004**: Unauthorized users cannot view or settle another household’s month in acceptance tests.
- **SC-005**: Accidental double-clicks on Settle result in at most one recorded settlement attempt for that click sequence.
- **SC-006**: Re-settle is not recorded unless the member confirms; the confirmation shows the live obligations that will be posted; canceling confirmation leaves the previous settlement unchanged.

## Assumptions

- Settlement **math**, default-account posting, stale marking, and member-only access stay as specified in existing household and settlement features; this spec only changes how Settle household **presents** that information and how Settle/Re-settle **feedback** works.
- Month selection follows the same UTC calendar-month control and address (`?month=`) already used on personal and household dashboards; arriving from the household dashboard keeps that month.
- Live obligations on this page reuse the existing who-owes-whom calculation; the page does not invent a second formula.
- First-time Settle does not need a confirmation dialog because the live list is already visible; Re-settle (out-of-date months only) does, because it replaces recorded payments. Re-settle confirmation quotes the **live** list (what will be recorded). A current settled month is left as-is with no destructive action.
- Success and error feedback live on the Settle page (not only a fleeting browser alert). A brief on-page confirmation is enough; a global notification system is out of scope.
- Household dashboard who-owes-whom **layout and badges are unchanged** (Live/Active/Stale may remain there). Settle household lists the same people and amounts and uses **You** on the viewer’s rows; Settle status labels are Not settled yet / Settled / Out of date only.
- A month with no household activity that existing settle rejects is an **error**, not a successful empty settlement (FR-008).
- The signed-in member’s id is passed into the settle view so **You** copy can be applied (display only).
- Personal cashflow diagrams and transaction lists are out of scope.
- English UI copy is sufficient for this change (no new localization project).
