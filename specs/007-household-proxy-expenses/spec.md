# Feature Specification: Household Proxy Expenses

**Feature Branch**: `007-household-proxy-expenses`

**Created**: 2026-08-12

**Status**: Draft

**Input**: User description: "For households, after a person joined a household, he or she should be able to create expenses and recurring expenses for others. Imagine a shared flat where spendings were tracked on paper—one person can say to another 'put it on the list for me please'. This should add an entry in the expenses of a person. For recurring expenses for a household, every person of the household should be able to create, edit and delete it for oneself or for another person. Premise: you need to trust the people you share a flat with."

## Clarifications

### Session 2026-08-12

- Q: When co-members may edit/delete another member’s existing expenses, what is in scope? → A: Household + proxy only — co-members may edit/delete household-tagged expenses of the other member, and any expense created via proxy for them; self-entered personal (untagged) expenses remain owner-only
- Q: When creating an expense for another member, what may the acting member create? → A: Household-tagged only — actor may create expenses for the other member only when tagged to a shared household
- Q: If the designated owner of a household recurring expense leaves the household, what happens to that definition? → A: Auto-disable — definition becomes inactive immediately; no further occurrences; already-generated expenses unchanged
- Q: When someone creates or edits a household expense for you, should you be notified? → A: No dedicated notification in this feature — rely on lists + attribution
- Q: When creating or editing a household expense for another member, which categories may the acting member choose? → A: Designated owner’s categories only (as if the owner were entering the expense)
- Q: (analyze remediation) How is non-owner GET-by-id authorized? → A: Same gate as shared-list mutate (owner, or household-tagged/proxy-created with active co-membership)—no personal ledger browse
- Q: (analyze remediation) Must untag warn in UI? → A: Yes — FR-016 warn that expense leaves household views
- Q: (analyze remediation) US2 UI scope? → A: Product UI must expose shared-list edit/void (not API-only)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Record a Household Expense for Another Member (Priority: P1)

An active household member records a one-off **household-tagged** expense **on behalf of** another active member of the same household (e.g., “put the groceries on the list for Alex”). The expense appears on **Alex’s** expense list and account as Alex’s spending, not as the recorder’s personal spend—exactly like writing Alex’s name on the shared paper list. Creating a personal (untagged) expense for someone else is not allowed.

**Why this priority**: This is the core shared-flat workflow; without it, only the spender can enter their own household lines.

**Independent Test**: With two active members in one household, member A creates a household-tagged expense attributed to member B; B’s history and balances reflect the expense; A’s personal spend totals do not include it as A’s own expense; attempting an untagged expense for B is rejected.

**Acceptance Scenarios**:

1. **Given** two active members A and B of the same household, **When** A creates an expense tagged to that household and chooses B as the person it belongs to, **Then** the expense is stored as B’s expense (B is the owner/payer) and appears in B’s expense list.
2. **Given** A creates a household-tagged expense for B, **When** B views their account balance and cashflow for that period, **Then** the amount is reflected as B’s outflow exactly as if B had entered it themselves.
3. **Given** A creates a household-tagged expense for B, **When** A views their own personal expense list and totals, **Then** that expense is not counted as A’s personal expense.
4. **Given** A is creating an expense for B, **When** A assigns an account, **Then** only B’s usable accounts (in a compatible currency) are offered—not A’s accounts.
5. **Given** A is creating an expense for B, **When** A assigns a category, **Then** only B’s categories are offered—not A’s categories.
6. **Given** A creates a household-tagged expense for B, **When** settlement or who-owes-whom is calculated for that month, **Then** B is treated as the payer of that amount under existing household split rules.
7. **Given** A attempts to create an expense for B **without** a household tag (personal/untagged), **When** they submit, **Then** the action is denied.

---

### User Story 2 - Correct or Remove a Shared-List Expense (Priority: P1)

Because the paper list can have mistakes, any active household member can **edit or delete** another active member’s expenses that are on the shared list: **household-tagged** expenses, and any expense **created via proxy** for that member. Self-entered personal (untagged) expenses stay owner-only—flatmates do not get a free pass into private personal lines.

**Why this priority**: Create-without-correct makes the shared list unsafe for real use; edit/delete closes the loop for the same trust model without oversharing private personal expenses.

**Independent Test**: Seed (1) a household-tagged expense owned by B (self- or proxy-created) and (2) a self-entered personal untagged expense by B; as member A, confirm A can edit/delete (1) but not (2); non-members cannot mutate any of B’s expenses.

**Acceptance Scenarios**:

1. **Given** a household-tagged expense owned by B where A and B share that household, **When** A edits amount, category, date, description, account (among B’s accounts), or household tagging from the product UI, **Then** the change is saved on B’s expense and B’s balances/totals update accordingly.
2. **Given** a household-tagged expense owned by B that was created via proxy, **When** A edits or deletes (voids) it from the product UI, **Then** the mutation succeeds and balances/settlement math update under existing void/delete rules.
3. **Given** a personal (untagged) expense that B entered themselves, **When** A attempts to edit or delete it, **Then** the action is denied even if A and B share a household (UI does not offer mutate; API returns forbidden).
4. **Given** an expense owned by B that A edited or deleted under the rules above, **When** anyone reviews the record, **Then** it remains clear who owns the expense (B) and that a household peer performed the change is attributable (who acted).
5. **Given** a user who is not an active member of any household shared with B, **When** they attempt to edit or delete B’s expense, **Then** the action is denied.
6. **Given** A is editing a household-tagged expense and removes the household tag, **When** they confirm the change, **Then** the UI has warned that the expense will leave household views before the save completes.

---

### User Story 3 - Recurring Expenses for Self or Another Member (Priority: P1)

Any active household member can create, edit, disable, and delete **household-scoped recurring expense** definitions that generate expenses **for themselves or for another active member** (e.g., Alex’s monthly rent share entered by Sam). Generated occurrences land on the designated person’s expenses and chosen account.

**Why this priority**: Recurring shared-flat costs are often entered by whoever keeps the list, not always by the person named on the line.

**Independent Test**: Member A creates a household recurring expense designated for member B; when an occurrence is due, exactly one expense is created for B; A then edits the amount and later deletes the definition; future months stop generating.

**Acceptance Scenarios**:

1. **Given** active members A and B of a household, **When** A creates a household-scoped recurring expense and selects B as the person it is for, **Then** the definition is saved with B as the expense owner for generated occurrences.
2. **Given** such a definition, **When** an occurrence becomes due, **Then** exactly one expense is created on B’s ledger/account with the definition’s amount and details (idempotent on rerun).
3. **Given** a household recurring expense definition (for A or for B), **When** any other active member edits amount, schedule, category (among the designated person’s categories), account (among the designated person’s accounts), active flag, or designated person (to another active member), **Then** the change is allowed and future occurrences use the updated definition.
4. **Given** a household recurring expense definition, **When** any active member disables or deletes it, **Then** no further occurrences are generated; already-created expenses remain subject to normal edit/delete rules.
5. **Given** a non-member, **When** they attempt to create, edit, or delete a household recurring expense for any member, **Then** the action is denied.
6. **Given** A creates a recurring expense for themselves within the household scope, **When** they save it, **Then** behavior matches designating themselves as the person it is for (same capabilities as designating another member).

---

### User Story 4 - Clear Attribution When Someone Else Put It On the List (Priority: P2)

When viewing an expense (or recurring definition) that was created or last changed by someone other than the owner, household members can see **who put it on the list** (and who last changed it), so the shared ledger stays understandable without breaking the “it belongs to Alex” ownership.

**Why this priority**: Trust plus clarity; attribution prevents “who wrote this?” confusion after the fact.

**Independent Test**: A creates an expense for B; B opens the expense detail and sees A as the person who recorded it while B remains the owner.

**Acceptance Scenarios**:

1. **Given** A created an expense for B, **When** B (or another member) views that expense, **Then** B is shown as the owner/payer and A is shown as the person who recorded it.
2. **Given** C later edits that expense, **When** a member views it, **Then** the latest actor is visible for the change without changing ownership away from B.
3. **Given** B created their own expense with no proxy, **When** viewing it, **Then** ownership and recorder are the same person (or recorder is simply B)—no false “on behalf of” implication.

---

### Edge Cases

- A tries to create an expense for B but A and B are not both active members of the same household → denied.
- A tries to create a personal (untagged) expense owned by B → denied (proxy create requires household tag).
- A tries to edit/delete B’s self-entered personal (untagged) expense while sharing a household → denied.
- Household tag removed from a **non-proxy** household expense owned by B → co-members lose mutate rights (now owner-only personal); owner retains full control.
- Household tag removed from a **proxy-created** expense → expense may become untagged, but proxy provenance remains so co-members who still share an active household with the owner retain shared-list mutate rights (FR-004). UI MUST have warned before untag (FR-016).
- B leaves the household (or is removed) → A can no longer create, edit, or delete expenses or recurring definitions **for B** via that household’s trust; existing historical expenses remain owned by B under normal personal rules.
- Designated person’s account is archived or unusable when creating or when a recurring occurrence generates → creation/generation fails clearly; no partial orphan expense.
- Changing the designated person on a recurring definition does not rewrite already-generated past expenses.
- Proxy edit/delete of an expense in a settled household month → existing stale-settlement rules still apply.
- Household with a single active member → proxy-for-others has no other target; self entry still works.
- Attempt to designate a pending invitee (not yet active member) as expense owner → denied.
- Recurring definition whose designated person later leaves the household → definition is **auto-disabled** immediately; no further occurrences are generated; already-generated expenses remain; members may later edit (e.g. reassign owner) and re-enable if desired while they remain active members.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: An active household member MUST be able to create a one-off **household-tagged** expense attributed to another active member of the same household (“proxy create”). Proxy create without a household tag MUST be rejected.
- **FR-002**: A proxy-created expense MUST appear on the designated person’s expense list and MUST affect that person’s account balance and personal cashflow as their expense.
- **FR-003**: When creating or editing an expense for another member, the system MUST require an account owned by the designated person (not the actor’s account) and MUST offer only the designated person’s categories (not the actor’s).
- **FR-004**: An active household member MUST be able to edit and delete (void) another active co-member’s expense only when that expense is **household-tagged** (for a household they both belong to) **or** was **created via proxy** for that owner (**shared-list mutate**). Self-entered personal (untagged) expenses MUST remain editable/deletable only by their owner. Subject to existing settlement-staleness rules. The product MUST expose shared-list mutate in the UI wherever household (or otherwise authorized) expense rows are shown for edit/void.
- **FR-005**: An active household member MUST be able to create, edit, disable, and delete household-scoped recurring **expense** definitions designated for themselves or for another active member of that household.
- **FR-006**: Occurrences generated from a household recurring expense definition MUST create expenses owned by the **designated owner** on that owner’s account, exactly once per due occurrence.
- **FR-007**: Changing a recurring definition’s designated owner, amount, schedule, or other fields MUST apply to future occurrences only; past generated expenses MUST NOT be silently rewritten.
- **FR-008**: Membership requirements for proxy create and shared-list mutate MUST follow **SR-001** (active co-membership of actor and designated owner at action time; deny closed otherwise).
- **FR-009**: Shared-list mutate scope MUST follow **FR-004** only. Sharing a household MUST NOT by itself grant mutate rights over the owner’s self-entered personal (untagged) expenses.
- **FR-010**: Expense ownership (who the spending belongs to) MUST remain the **designated owner**; the acting member is recorded separately as the recorder/last actor for attribution.
- **FR-011**: When presenting a proxy-created or shared-list-edited expense (or a recurring definition managed for someone else), the product MUST show the designated owner and who recorded or last changed it in a way household members can understand.
- **FR-012**: Personal recurring definitions that are not household-scoped remain owner-managed only (unchanged): household proxy CRUD applies to household-scoped recurring **expenses** as specified here.
- **FR-013**: Creating income or recurring income on behalf of another person is out of scope for this feature.
- **FR-014**: When the designated owner of a household-scoped recurring expense definition ceases to be an active member of that household (leave or removal), the system MUST **auto-disable** that definition immediately so no further occurrences generate. Already-generated expenses MUST remain unchanged. Active members MAY later edit (including reassigning designated owner/account) and re-enable the definition.
- **FR-015**: This feature MUST NOT require a dedicated in-app or email notification when a co-member proxy-creates or shared-list-mutates an expense for another member; discovery relies on existing lists and owner/recorder attribution (User Story 4).
- **FR-016**: When a user removes the household tag from an expense in the product UI, the product MUST warn that the expense will leave household views (co-members may lose easy discovery). Shared-list mutate MAY still apply after untag if the expense was created via proxy (**FR-004**).

### Security Requirements *(mandatory when feature touches auth, sessions, or expense data)*

- **SR-001**: Proxy create and shared-list mutate of expenses, and household recurring expense definition mutations, MUST be allowed only between users who share at least one **active** household membership; otherwise deny closed. Shared-list mutate MUST further be limited to household-tagged or proxy-created expenses (**FR-004**)—not the owner’s entire personal ledger.
- **SR-002**: Non-members and pending invitees MUST NOT be selectable as designated expense owners and MUST NOT exercise proxy rights.
- **SR-003**: Authentication remains required for all expense and recurring mutations; proxy rights do not create anonymous or invite-link write access.
- **SR-004**: Attribution of who performed a proxy action MUST be retained for household-visible audit of the change (owner vs actor), without exposing session secrets or credentials.
- **SR-005**: Leaving or being removed from a household MUST revoke that user’s ability to proxy for remaining members via that household; it MUST NOT grant new access to other households’ members’ ledgers.

### Calculation Requirements *(mandatory when feature involves amounts, totals, balances, or conversions)*

- **CR-001**: A proxy-created or shared-list-edited expense MUST use the same integer minor-unit amount rules as self-entered expenses; totals and balances MUST remain exact.
- **CR-002**: Account balance impact of a proxy expense MUST follow the same formula as a self-entered expense of the same owner, amount, account, and void state.
- **CR-003**: Household settlement and who-owes-whom MUST treat the designated owner as the payer of a household-tagged proxy expense; the recording actor MUST NOT be treated as payer solely because they entered it.
- **CR-004**: Recurring-generated proxy expenses MUST use the same exact amounts and idempotent occurrence rules as existing recurring generation.

### Key Entities

- **Expense (proxy-capable)**: Still has a single owner (the person whose spending it is), amount, currency, effective date, account, optional household tagging; additionally records proxy provenance and the acting user who created and/or last modified it when different from the owner.
- **Designated Owner**: The household member the expense or recurring expense is for; owns the resulting ledger impact.
- **Acting Member**: The household member who creates or changes the record on the shared list.
- **Household Recurring Expense Definition (proxy-capable)**: Household-scoped recurring expense template that includes a designated owner (self or another active member), account belonging to that owner, schedule, amount, and active flag; editable by any active household member.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In acceptance tests with two members, 100% of household-tagged expenses created by A for B appear on B’s expense list and affect B’s balance, and 0% are counted as A’s personal expenses; 100% of attempts to create an untagged expense for B are denied.
- **SC-002**: In acceptance tests, 100% of allowed shared-list edit/delete actions (household-tagged or proxy-created) by an active co-member update B’s ledger exactly; 100% of attempts on B’s self-entered personal untagged expenses are denied; 100% of attempts by non-co-members are denied.
- **SC-003**: Household recurring expenses designated for another member generate exactly one owned-by-designated-person expense per due occurrence in 100% of generation tests (no duplicates on rerun).
- **SC-004**: In settlement/who-owes-whom fixtures, 100% of household-tagged proxy expenses attribute paid amounts to the designated owner, not the recording actor.
- **SC-005**: In UI review of proxy-created expenses, reviewers can identify owner vs recorder in 100% of sampled cases.
- **SC-006**: After a member leaves the household, 100% of subsequent proxy attempts toward that former co-member via that household are denied in acceptance tests; 100% of household recurring expense definitions designated for that member are auto-disabled with no further occurrences.
- **SC-007**: For fixture amounts, 100% of proxy expense balance and total checks match independent minor-unit arithmetic (same as self-entered equivalents).
- **SC-008**: In UI review, 100% of sampled untag flows show a warning that the expense will leave household views before the tag is removed (FR-016).

## Assumptions

- Shared-flat **trust** is intentional product policy for the **shared list** (household-tagged lines and proxy-created lines), not a full takeover of each member’s private personal ledger; finer-grained per-expense approvals are out of scope.
- Terminology: **designated owner** = ledger payer (`userId` / API `ownerUserId`); **shared-list mutate** = co-member edit/void under FR-004; **proxy create** = create with `ownerUserId` ≠ actor and household tag required.
- Proxy **create** applies only to **household-tagged** expenses (and household-scoped recurring expenses); creating a personal (untagged) expense for another person is out of scope / denied. Incomes and personal-only recurring definitions outside household scope remain unchanged and not proxy-enabled.
- One-off shared-list **edit/delete** is in scope for household-tagged and proxy-created expenses (not only create), including product UI entry points—consistent with the paper-list analogy and with full CRUD on household recurring expenses. Owner-only remains for self-entered personal untagged expenses.
- Untag warning (FR-016) is required in the UI; API untag without a UI still permitted for owners/shared-list actors but product surfaces must warn.
- “For another person” means the other person is the **expense owner/payer**; the actor is not paying from their own account unless they designate themselves.
- Existing household recurring rules from prior specs (any active member may manage household-scoped recurring definitions; monthly schedule; disable/delete ends series; create/activate skip and catch-up behavior) remain in force; this feature **adds designated-owner selection** (self or other member) and clarifies shared-list mutate for one-off household expenses.
- Attribution (created by / last changed by) is required for clarity and constitution-aligned intentional mutation; a full forensic audit log UI beyond owner vs actor is not required in v1.
- Currency rules unchanged: designated person’s account currency must remain compatible with personal/household currency constraints already specified.
- Pending invitees cannot be designated owners and have no proxy rights until they are active members.
- Auto-disable on designated-owner leave (FR-014) is preferred over delete so history of the recurring template can be reviewed or revived after reassignment.
- No new notification channel for proxy actions in v1; attribution on the expense/recurring record is sufficient.
- Category selection for proxy create/edit uses the **designated owner’s** category set only (same as self-entry for that owner).
