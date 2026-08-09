# Feature Specification: Mobile Navigation

**Feature Branch**: `004-mobile-navigation`

**Created**: 2026-08-09

**Status**: Implemented

**Input**: User description: "the current view works on desktop and on tablets - on smartphones the navigation is not working, as the navigation items are missing. please check the current implementation for mobile usage and try to make it work without sacrificing on design consistency"

## Clarifications

### Session 2026-08-09

- Q: Where should Dashboard and Households appear on phone widths? → A: Separate menu/disclosure for primary destinations; profile menu stays account-only (Settings / Sign out)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Reach Primary Destinations on a Phone (Priority: P1)

A signed-in user on a smartphone-width screen can open **Dashboard** and **Households** from the app chrome without rotating to landscape or using a tablet. Today those primary destinations are not available in the header on phone widths, so navigation feels broken.

**Why this priority**: Without primary navigation, phone users cannot move between core areas of the product even though the rest of the signed-in shell loads.

**Independent Test**: At a phone-width viewport, confirm Dashboard and Households are reachable from the shell (menu or equivalent), each link lands on the correct page, and the desktop/tablet horizontal nav still works unchanged at wider widths.

**Acceptance Scenarios**:

1. **Given** a signed-in user on a phone-width viewport, **When** they look at the app header, **Then** they can access Dashboard and Households through a clear **separate** mobile navigation control (not via the profile menu, and not only by guessing URLs).
2. **Given** that mobile control is open, **When** they choose Dashboard or Households, **Then** they navigate to that destination and the control closes so content is not obscured.
3. **Given** a tablet- or desktop-width viewport, **When** viewing the same shell, **Then** the existing horizontal primary navigation remains visible and usable (design parity with today’s wide layout).
4. **Given** a phone-width viewport, **When** using the shell, **Then** brand/home, add-transaction, and profile actions remain available alongside the restored primary destinations.

---

### User Story 2 - Mobile Nav Matches Existing Visual Language (Priority: P2)

Mobile navigation uses the same visual language as the current shell (typography, soft surfaces, borders, accent treatment, spacing) so phones do not feel like a separate product skin.

**Why this priority**: The request explicitly requires fixing mobile use without sacrificing design consistency.

**Independent Test**: Side-by-side compare phone and desktop shell; mobile menu/panel reuses the same surface, border, radius, and text styles as existing header menus (e.g. profile menu), without introducing a conflicting pattern set.

**Acceptance Scenarios**:

1. **Given** the mobile navigation is open, **When** a reviewer compares it to the profile menu and header, **Then** it shares the same visual vocabulary (soft panels, line borders, muted/ink text hierarchy) rather than a dense or flashy alternate system.
2. **Given** phone widths where the header is crowded, **When** labels or controls are compacted, **Then** primary actions remain recognizable and tappable without clipping or overlapping.

---

### User Story 3 - Keyboard and Assistive Access for the Mobile Control (Priority: P3)

Users who open the mobile navigation with keyboard or assistive technology can operate it predictably (open, choose a destination, dismiss).

**Why this priority**: Navigation is a critical path; inaccessible disclosure would leave some users stuck on phones and small windows.

**Independent Test**: With keyboard only at phone width: open the control, move to Dashboard and Households, activate a link, dismiss with Escape; screen-reader name conveys that it is primary navigation.

**Acceptance Scenarios**:

1. **Given** focus is on the mobile navigation control, **When** the user activates it, **Then** the primary destinations are exposed and focus is not trapped without an escape path.
2. **Given** the mobile navigation is open, **When** the user presses Escape or activates a destination, **Then** the panel closes and focus returns to a sensible control (the toggle or the activated destination’s page).

---

### Edge Cases

- Very narrow widths with long display names: profile label may already truncate; mobile nav must still open and show full destination names.
- Landscape phone that crosses the tablet breakpoint: horizontal nav may appear; both patterns must remain usable without duplicate conflicting chrome.
- Opening profile menu and mobile nav in sequence: only one overlay should remain usable (closing one when opening the other is acceptable).
- Touch targets for mobile nav links and the toggle must be easy to tap (no hairline hit areas).
- Empty or loading page content must not hide the shell navigation.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: On phone-width viewports, the signed-in app shell MUST provide access to the same primary destinations available on wider layouts: Dashboard and Households.
- **FR-002**: On tablet- and desktop-width viewports, the existing horizontal primary navigation MUST remain available and visually consistent with the current wide design.
- **FR-003**: Choosing a primary destination from mobile navigation MUST navigate to that destination and dismiss the temporary mobile navigation surface.
- **FR-004**: Mobile navigation MUST preserve access to brand/home, add-transaction, and profile/settings/sign-out already present in the shell.
- **FR-005**: Mobile navigation presentation MUST reuse the app’s existing shell visual language (surfaces, borders, typography, spacing) rather than introducing a conflicting style system.
- **FR-006**: The mobile navigation control MUST expose an accessible name indicating primary navigation and MUST be operable with keyboard (open, activate links, dismiss with Escape).
- **FR-007**: On phone-width viewports, Dashboard and Households MUST be offered through a **separate** primary-navigation disclosure control; they MUST NOT be folded into the profile menu. The profile menu remains account-only (Settings and Sign out).
- **FR-008**: On tablet- and desktop-width viewports, the separate phone disclosure MUST NOT appear alongside the horizontal primary navigation (no duplicate primary chrome).

### Security Requirements

- **SR-001**: Mobile navigation MUST NOT expose destinations or actions beyond what the signed-in shell already allows; unauthenticated users remain on existing sign-in flows.

### Key Entities

- **App shell**: Shared chrome for signed-in pages (brand, primary destinations, add transaction, profile).
- **Primary destinations**: Dashboard and Households (same set as today’s wide header links).
- **Mobile navigation control**: Phone-width affordance that reveals primary destinations when the horizontal nav is not shown.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of phone-width acceptance checks, Dashboard and Households are reachable from the shell without manually entering a URL.
- **SC-002**: In 100% of tablet- and desktop-width checks, the horizontal primary navigation remains visible and each link reaches the correct page.
- **SC-003**: In visual review, mobile navigation is judged consistent with the existing shell (same family of surfaces/type) by the product owner or equivalent reviewer.
- **SC-004**: Keyboard-only users can open mobile nav, activate a primary destination, and dismiss with Escape in under 30 seconds in a scripted walkthrough.
- **SC-005**: No regression: add-transaction and profile/settings/sign-out remain usable on phone widths in the same walkthrough.

## Assumptions

- Phone-width means viewports below the breakpoint where the current horizontal primary nav already appears (today’s tablet/desktop shell); that wide layout stays the reference for “working” navigation.
- Primary destinations in scope are exactly Dashboard and Households; Settings remains under the profile menu as today.
- Confirmed pattern: a separate compact menu/disclosure on phone widths listing Dashboard and Households in a panel aligned with the existing profile menu styling—not a bottom tab bar, not always-visible inline links, and not relocating primary destinations into the profile menu.
- Design consistency means matching current shell tokens and patterns, not a full visual redesign of desktop.
- Content pages (Sankey, tables, dialogs) may still scroll horizontally where they already do; this feature focuses on shell navigation availability.
