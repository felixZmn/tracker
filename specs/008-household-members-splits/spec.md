# Feature Specification: Household Members & Configurable Splits

**Feature Branch**: `008-household-members-splits`

**Created**: 2026-08-13

**Status**: Draft

**Input**: User description: "the household feature is still missing a few things. first, there is currently no view where i can see who is part of an household, where i can remove people from an household or leave the household. then, currently there is only a fixed split ratio. but what i want is a freely configurable split ratio between the people of an household."

## Clarifications

### Session 2026-08-13

- Q: Who may remove another member? → A: Any active member can remove any other current member (leave is still how you remove yourself)
- Q: Which unsettled months block leave or remove? → A: Block any month where they paid a household expense or appear in that month’s effective split
- Q: Who sets the new default split when someone joins? → A: The invitee sets the full split for everyone when accepting the invite
- Q: What happens if the last remaining member wants to leave? → A: Last remaining member cannot leave or be removed; dissolving a household is out of scope
- Q: How is the default split updated when someone leaves or is removed? → A: Optional new split during leave/remove; if omitted, remaining shares scale in proportion
- Q: If remaining members’ prior shares all total 0% (the departing person held 100%), how is the new default assigned? → A: Equal shares among remaining members, using the same leftover rule as other exact splits; not a silent equal reset when a real proportion exists

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See Who Is in the Household (Priority: P1)

An active household member opens a household members view and sees **who currently belongs** to that household, identified by a human-readable name (and email if needed to tell people apart), together with each person’s **current default share** of household expenses. Pending invites are listed separately as not-yet-members so the roster is not confused with people already in the split.

**Why this priority**: Without a roster, members cannot tell who they are splitting with, cannot target a removal, and cannot set a meaningful split.

**Independent Test**: With a household of two active members and one pending invite, open the members view as either member; confirm both members are listed with names and current shares, the pending invitee is shown as pending (not as a member), and a non-member cannot see the roster.

**Acceptance Scenarios**:

1. **Given** an active member of a household with at least two people, **When** they open that household’s members view, **Then** they see every current member with a recognizable name and that member’s current default split share.
2. **Given** a pending invite for the household, **When** a member views the roster, **Then** the invitee appears as pending and is not treated as a current member or included in the current default split.
3. **Given** a user who is not an active member of the household, **When** they try to open that household’s members view, **Then** access is denied.
4. **Given** the members view, **When** a member looks at the current split, **Then** the listed shares across current members add up to exactly 100%.
5. **Given** a current member assigned 0% of the default split, **When** any member opens the roster, **Then** that person is still listed as a current member with a 0% share.

---

### User Story 2 - Set a Free Default Split Among Members (Priority: P1)

Any active member can **change the household’s default split** so each current member has an explicit share they choose (for example 70% / 30%, or 50% / 25% / 25%) instead of being stuck with a single fixed or equal-only ratio. The new default applies from the change onward; earlier expenses keep the split that was in effect when they were recorded. Per-expense overrides remain available as today and are not replaced by this default.

**Why this priority**: Fair shared-flat costs are rarely an equal split; a fixed ratio makes settlement wrong for the household’s real agreement.

**Independent Test**: Start from an equal two-person split; set a new default of 70% / 30%; add one household expense before and one after the change; confirm each expense uses the split that applied at its time, and a save that does not total 100% is rejected.

**Acceptance Scenarios**:

1. **Given** an active member viewing the household, **When** they set a new default split that assigns a share to every current member and the shares total 100%, **Then** that split becomes the household default for expenses from that point forward.
2. **Given** a proposed split that does not total 100%, or that omits a current member, **When** they try to save it, **Then** the change is rejected and the previous default remains in effect.
3. **Given** a household expense recorded before a split change and another after, **When** settlement or who-owes-whom is calculated, **Then** each expense uses the default that was in effect at its time (unless that expense has its own override).
4. **Given** a household expense with a per-expense override, **When** the household default later changes, **Then** that expense still uses the override for owed amounts.
5. **Given** a member with a 0% default share, **When** a household expense uses the default split, **Then** that member owes nothing for that expense and the other members’ shares still total 100%.
6. **Given** past split versions, **When** a member reviews split history, **Then** they can see which default applied in which period, with member names (not opaque identifiers) and percentages.
7. **Given** a new member accepting an invite, **When** they join, **Then** they set the full default split for every current member (including themselves) as part of accept; equal shares are only a starting suggestion, not a locked rule. The household MUST NOT complete the join until that split includes every current member and totals 100%.

---

### User Story 3 - Leave the Household (Priority: P1)

An active member can **leave** a household they belong to. After leaving they no longer see that household’s shared views or act as a member. Historical expenses they already recorded stay on their personal history. Leave is blocked until every **UTC calendar month** is settled where they **paid** a household expense **or appear in that month’s effective split** (including months where someone else paid and they still owe a share), with a clear explanation of which months remain.

**Why this priority**: Membership must be reversible for the person who joined; without leave, the roster and split cannot stay accurate when someone moves out.

**Independent Test**: As a non-last member with all relevant months settled, leave; confirm they lose household access and remaining members still see an updated roster and a valid 100% default split; repeat with an unsettled month and confirm leave is blocked with those months named.

**Acceptance Scenarios**:

1. **Given** an active member who is not the last remaining member, and every UTC calendar month where they paid a household expense or appear in that month’s effective split is settled, **When** they confirm leave, **Then** they are no longer a member and no longer see that household’s members, dashboard, or settlement actions.
2. **Given** an unsettled UTC calendar month where the member did not pay but is listed in the effective split of a household expense, **When** they try to leave, **Then** leave is blocked and that month is named (`YYYY-MM`).
3. **Given** a successful leave without a replacement split, **When** remaining members open the roster, **Then** the former member is gone, and remaining members’ prior shares are scaled in proportion to total exactly 100% (if those prior shares were all 0%, they receive equal shares totaling 100%).
4. **Given** a successful leave where the departing member supplied a valid replacement split for those who remain, **When** remaining members open the roster, **Then** that supplied split is the new default.
5. **Given** the last remaining active member, **When** they try to leave, **Then** leave is blocked with an explanation that a household must keep at least one member (dissolving a household is out of scope).
6. **Given** a member who left, **When** they view their personal expense history, **Then** expenses they already own remain visible on their personal ledger.

---

### User Story 4 - Remove Someone Else from the Household (Priority: P2)

Any active member can **remove any other current member** from the household (for example after a flatmate moves out and does not leave themselves). There is no household-admin or creator-only privilege for this. The same settlement-before-exit rules apply as for leave. The removed person loses household access; remaining members keep a valid 100% default split. A member cannot use remove to bypass last-member or unsettled-month rules. Self-exit uses leave, not remove.

**Why this priority**: Leave covers the cooperative case; remove covers the case where the remaining household must update membership without the other person taking the action.

**Independent Test**: As member A, remove settled member B; B loses access; roster and split update. Attempt to remove B while B has an unsettled month, and attempt to remove the last remaining member; both are blocked.

**Acceptance Scenarios**:

1. **Given** two or more active members and every UTC calendar month where the target paid a household expense or appears in that month’s effective split is settled, **When** an active member confirms removal of the other person, **Then** the target is no longer a member and cannot open that household’s shared views.
2. **Given** an unsettled UTC calendar month where the target did not pay but appears in the effective split, **When** someone tries to remove them, **Then** removal is blocked and that month is named (`YYYY-MM`).
3. **Given** a successful removal without a replacement split, **When** remaining members view the roster and default split, **Then** the removed person is absent and remaining shares are scaled in proportion to total exactly 100% (if those prior shares were all 0%, they receive equal shares totaling 100%).
4. **Given** a successful removal with a valid replacement split supplied by the actor, **When** remaining members view the roster, **Then** that supplied split is the new default.
5. **Given** the last remaining member, **When** anyone tries to remove them, **Then** the action is blocked.
6. **Given** a non-member, **When** they try to remove anyone from the household, **Then** the action is denied.

---

### Edge Cases

- A non-member or pending invitee tries to view the roster, change the split, leave, or remove someone → denied.
- Split save with shares that do not total 100%, negative shares, or a missing current member → rejected; previous default unchanged.
- Split save that includes a pending invitee or a former member as if they were current → rejected.
- Invite accept with a split that omits a current member, omits the joining person, or does not total 100% → accept is rejected; the invite stays pending and the previous household default is unchanged.
- Leave or remove while any **UTC calendar month** is unsettled where the target paid a household expense or is listed in that month’s effective split → blocked with those months named as `YYYY-MM` (a 0% share still counts as appearing in the split).
- An unsettled UTC calendar month with household expenses whose effective split does **not** include the departing person, and which they did not pay → does **not** block their leave or removal.
- Leave or remove of the last remaining active member → blocked.
- Member leaves or is removed while they are the designated person on a household recurring expense → that definition is auto-disabled (existing household recurring rule); already-generated expenses stay.
- After leave or remove, remaining members’ default split must be a complete 100% assignment; if the actor does not supply a replacement split, remaining members’ existing shares are scaled in proportion so they still total 100% (not silently reset to equal unless they were already equal).
- Leave or remove without a replacement split when remaining members’ prior shares all total 0% (the departing person held 100%) → remaining members receive **equal** shares totaling 100%, using the same leftover rule as other exact splits. This is the only case where equal shares are assigned automatically; it is not used when a real proportion exists.
- Leave or remove with an invalid replacement split (wrong total, missing remaining member, includes the departing person) → rejected; membership and the previous default stay unchanged.
- A 0% share is allowed for a current member; that person still appears on the roster and can later receive a non-zero share.
- Two members save a new default split around the same time → last successful save wins: it becomes the current default and the previous current version is closed at that time. There is no merge of in-flight edits. Incomplete or invalid saves are rejected and do not replace the current default. Expenses resolve against the default (or override) that was in effect at their time.
- Household with a single member → roster shows that one person at 100%; split editor allows only that assignment; leave/remove remain blocked.
- Display names missing → fall back to email (or another stable human-readable identifier) so the roster is never a list of opaque ids.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: An active household member MUST be able to open a members view for that household that lists every current member with a human-readable identity and that member’s current default split share.
- **FR-002**: The members view MUST distinguish pending invitees from current members; pending invitees MUST NOT appear as current members and MUST NOT be part of the current default split.
- **FR-003**: Any active household member MUST be able to set a new household default split that assigns an explicit share to every current member. Shares MUST be freely chosen (not limited to equal splits). Equal shares MAY be offered as a convenience starting point only.
- **FR-004**: A new default split MUST be rejected unless it includes every current member exactly once and the shares total exactly 100%. The previous default MUST remain in effect when a save is rejected.
- **FR-005**: Default split changes MUST be historized: expenses without a per-expense override MUST use the household default that was in effect at the expense’s time; later default changes MUST NOT rewrite the split used by earlier expenses. When two valid default-split saves complete, the **later successful save** is the current default (the previous current version is closed then). The product MUST NOT merge concurrent in-flight edits.
- **FR-006**: The product MUST present split history with member identities and percentages so members can see which default applied in which period.
- **FR-007**: An active member MUST be able to leave a household, subject to **FR-010** and **FR-011**.
- **FR-008**: Any active member MUST be able to remove any other current member from the household, subject to **FR-010** and **FR-011**. There is no separate admin or creator-only remove right. Removing oneself is the leave path (**FR-007**).
- **FR-009**: After a member leaves or is removed, they MUST immediately lose access to that household’s shared views and membership actions; their already-owned personal expenses (including past household-tagged and settlement rows on their ledger) MUST remain on their personal history.
- **FR-010**: The system MUST block leave and removal until every **UTC calendar month** (`YYYY-MM`) is settled in which the departing member **paid** a non-voided household expense **or is listed in the effective split** of a non-voided household expense in that month (including a 0% share). The product MUST name those months as `YYYY-MM`. UTC months whose household expenses neither were paid by them nor list them in the effective split MUST NOT block exit.
- **FR-011**: The system MUST block leave and removal when it would leave the household with zero active members. Dissolving, archiving, or deleting a household is out of scope for this feature.
- **FR-012**: Leave and remove MUST allow the actor to optionally supply a replacement default split for remaining members. If supplied, it MUST include every remaining member exactly once and total exactly 100% or the leave/remove is rejected. If omitted and remaining members’ prior shares total more than 0%, those shares MUST be scaled in proportion to total exactly 100% (not reset to equal unless they were already equal). If omitted and remaining members’ prior shares all total 0% (the departing person held 100%), remaining members MUST receive equal shares totaling 100%, using the same leftover rule as other exact splits.
- **FR-013**: When a pending invite is accepted, the **invitee** MUST set the new default split for **every current member including themselves**. Equal shares MAY be shown as a starting suggestion only. Accept MUST be rejected unless that split includes every current member exactly once and totals exactly 100%. After join, any active member MAY change the default as in **FR-003**.
- **FR-014**: Per-expense split overrides remain available and, when present, continue to override the household default for that expense only (existing household settlement behavior).
- **FR-015**: Leave and remove MUST require an explicit confirmation before they take effect.
- **FR-016**: A current member MAY be assigned a 0% default share; they remain a member and remain visible on the roster.

### Security Requirements *(mandatory when feature touches auth, sessions, or expense data)*

- **SR-001**: Roster, split history, default-split changes, leave, and remove MUST require an authenticated active member of that household; otherwise deny closed.
- **SR-002**: Pending invitees and former members MUST NOT read the roster, change the split, or remove others.
- **SR-003**: After leave or removal, the former member MUST NOT read or mutate that household’s shared data; they MUST retain only their own personal records as already specified for ended membership.
- **SR-004**: Any current member MAY change the default split, leave themselves, or remove any other current member. There is no household-admin role and no creator-only remove privilege.
- **SR-005**: Member identities shown on the roster are limited to what co-members need to recognize each other (name and email as used for invites). Session secrets and credentials MUST NOT appear.

### Calculation Requirements *(mandatory when feature involves amounts, totals, balances, or conversions)*

- **CR-001**: Household default shares MUST be exact percentage amounts that sum to 100% across current members. Floating-point money MUST NOT be used when turning those shares into owed amounts.
- **CR-002**: For an expense that uses the household default, each member’s owed share MUST equal the expense amount × that member’s share, with the existing single rounding rule so the sum of owed shares equals the expense amount exactly.
- **CR-003**: Effective split for an expense remains: per-expense override if present; otherwise the historized household default in effect at the expense’s date/time.
- **CR-004**: Scaling remaining shares after a member leaves or is removed MUST preserve integer exactness: remaining shares MUST be non-negative, MUST include every remaining member, and MUST total exactly 100%. Remainder from scaling MUST be assigned by a single documented rule (not ad hoc in the view and again in settlement). When remaining prior shares total 0%, that documented rule is equal shares among remaining members with the same leftover assignment used for other exact splits.
- **CR-005**: Who-owes-whom and month settlement MUST keep using each expense’s effective split; changing the current default MUST NOT alter obligations for expenses that already have an effective split from an earlier default or an override.

### Key Entities

- **Household**: A named shared pool with a single currency, a membership list, and a current default split.
- **Household Membership**: An active association of a person to a household; required to appear on the roster, participate in the default split, and use shared household views. Ended membership (left or removed) is not current.
- **Household Member Roster**: The member-facing view of current members (identity + current share) and pending invites (not yet members).
- **Default Split**: The household’s current assignment of expense shares to current members, totaling 100%. Replaced by a new historized version when members change it or when membership changes require a new valid assignment.
- **Split Ratio Version**: A dated default-split assignment so past expenses keep the shares that applied at their time.
- **Pending Invite**: An invitation that has not been accepted; visible as pending, not a member, not in the default split.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In acceptance tests, 100% of active members can open the members view and correctly identify every current co-member and that co-member’s current default share on the first visit; 100% of non-member attempts to open it are denied.
- **SC-002**: Reviewers can complete “see who is in this household and what share each person has” in under 30 seconds on a household of up to 6 members without using opaque identifiers.
- **SC-003**: In fixtures, 100% of saved default splits that the product accepts total exactly 100% and include every current member; 100% of invalid splits (wrong total, missing member, extra non-member) are rejected and leave the prior default unchanged.
- **SC-004**: For sample months with a default change mid-period, 100% of expenses without overrides use the default that applied at their time; 100% of expenses with a per-expense override keep that override after the default change; 100% of independently calculated owed amounts match the product’s settlement/who-owes-whom figures.
- **SC-005**: In leave/remove tests, 100% of attempts are blocked (with those UTC `YYYY-MM` months named) when an unsettled UTC calendar month exists where the departing member paid a household expense or appears in that month’s effective split, including 0% share; 100% of attempts are allowed when the only unsettled UTC months do not include them as payer or in the effective split; 100% of attempts that would leave zero members are blocked; 100% of allowed leaves/removals revoke household access for the departing person and leave remaining members with a 100% default split.
- **SC-006**: After a 70% / 30% default is saved, 100% of new household expenses without an override allocate owed amounts to that 70/30 split (exact under the rounding rule), demonstrating the default is not limited to equal shares.
- **SC-007**: 100% of sampled split-history entries show recognizable member identities and percentages for the period they cover.

## Assumptions

- This feature fills a product gap on top of existing household behavior: invites, historized splits, per-expense overrides, and month settlement remain in force. Leave and remove are blocked until every **UTC calendar month** is settled where the departing member paid a household expense or appears in that month’s effective split—not only months they paid. Settlement months match existing household UTC `YYYY-MM` rules.
- There is no household-admin role; any active member may view the roster, change the default split, invite (already specified), remove any other current member, or leave themselves—consistent with the existing shared-flat trust model.
- Dissolving, archiving, or deleting a household is out of scope; the last remaining member cannot leave or be removed. They keep a 100% default share until someone else joins.
- Equal shares remain a convenience suggestion when a household is created (creator 100%) or when a new member is about to join; they are not the only allowed default. The **invitee** is the person who enters the first post-join default (full split for everyone) at accept time; other members can change it afterward.
- When someone leaves or is removed, the actor MAY enter a replacement split for remaining members; if they omit it, remaining shares are scaled in proportion rather than reset to equal. If remaining prior shares all total 0% (departing person held 100%), remaining members get equal shares totaling 100% — the only automatic equal assignment on exit. Remaining members can immediately set any other valid default on the roster.
- A 0% share is a valid way to keep someone in the household without charging them under the default (they can still pay expenses and still use per-expense overrides).
- Pending invites stay on the existing invite flows; the members view only needs to show they are pending so the roster is complete.
- Recurring household expenses designated for a member who leaves or is removed continue to auto-disable as already specified; this feature does not change that rule.
- Human-readable identity means the person’s display name when available, otherwise the email used for the household invite.
- Per-expense split overrides are unchanged; this feature makes the **household default** freely editable and visible next to membership.
