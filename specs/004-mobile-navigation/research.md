# Research: Mobile Navigation

## Decision: Separate PrimaryNavMenu disclosure below `sm`

**Decision**: Add a phone-only disclosure (`PrimaryNavMenu`) visible with `sm:hidden`, listing Dashboard and Households. Keep existing horizontal `<nav aria-label="Primary">` as `hidden sm:flex`.

**Rationale**: Matches clarified FR-007/FR-008; reuses the Tailwind breakpoint already used by the shell (`sm` = 640px); avoids folding nav into the account menu.

**Alternatives considered**:
- Links inside ProfileMenu on phone only: rejected by clarification.
- Always-visible inline links on phone: crowded next to Add + Profile; rejected by clarification.
- Bottom tab bar: heavier redesign; out of scope for design consistency.

## Decision: Mirror ProfileMenu interaction and styling

**Decision**: Implement open state, Escape, outside-click dismiss, `aria-haspopup` / `aria-expanded` / `aria-controls`, and panel classes aligned with `ProfileMenu` (`rounded-soft border border-line bg-surface shadow-soft`, link row hover).

**Rationale**: Spec requires design consistency and keyboard behavior; copying a proven in-app pattern reduces UX drift and a11y gaps.

**Alternatives considered**:
- Full-screen drawer / sheet: more motion and layout work than needed for two links.
- Native `<details>`: weaker a11y control and styling consistency.

## Decision: Optional mutual exclusivity via AppShell

**Decision**: Prefer closing one menu when the other opens (lift a simple “which menu is open” signal or callbacks). Acceptable if only “last opened wins” via stacking; document as nice-to-have if timeboxed.

**Rationale**: Spec edge case allows closing one when opening the other; prevents two panels fighting for the same corner.

**Alternatives considered**:
- Independent open state only: simpler but can show two panels; acceptable fallback.

## Decision: Verify with Playwright viewport sizes

**Decision**: Add `tests/e2e/mobile-nav.spec.ts` using phone (~390×844) and tablet/desktop (≥640 width) viewports; assert disclosure vs horizontal nav visibility and that links navigate.

**Rationale**: Constitution Verified Behavior; viewport bugs are exactly what unit tests miss.

**Alternatives considered**:
- Manual-only QA: insufficient for regressions.
- Pure RTL without viewport CSS: Tailwind responsive classes need real layout/media or Playwright.

## Decision: Compact Add label only if needed

**Decision**: After placing the menu control, if the header still overflows, shorten the Add button label on `max-sm` (e.g. “Add”) while keeping an accessible name that includes “transaction”.

**Rationale**: FR-004 / US2 crowding; do not block MVP on label polish if two links + menu already fit.
