# Implementation Plan: Mobile Navigation

**Branch**: `004-mobile-navigation` | **Date**: 2026-08-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-mobile-navigation/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Restore primary navigation (Dashboard, Households) on phone-width viewports by adding a **separate** disclosure control in `AppShell`, styled like `ProfileMenu`, while keeping the existing horizontal `sm+` nav. Profile menu stays account-only. No API or data-model changes—shell UI and a11y only, with Playwright (or equivalent) checks at narrow and wide viewports.

## Technical Context

**Language/Version**: TypeScript 5.x / Node.js 22 LTS (unchanged)

**Primary Dependencies**: Next.js 15 App Router, React 19, Tailwind CSS (default `sm` = 640px breakpoint already used by primary nav), Next.js `Link` (unchanged)

**Storage**: N/A — no persistence

**Testing**: Playwright e2e viewport checks for phone vs `sm+` shell; optional lightweight component/unit checks for open/close/Escape if extracted helpers are pure enough

**Target Platform**: Responsive web; phone &lt; 640px, tablet/desktop ≥ 640px (match current `sm:flex` primary nav)

**Project Type**: Web application (fullstack Next.js at repo root)

**Performance Goals**: Menu open/close is client-only; no new network calls

**Constraints**: Separate disclosure (not profile menu); no duplicate primary chrome at `sm+`; match existing shell tokens (`rounded-soft`, `border-line`, `bg-surface`, `shadow-soft`); keyboard Escape + accessible name; signed-in shell only

**Scale/Scope**: App chrome only (`AppShell` / new small nav component); out of scope: bottom tabs, content-page overflow (Sankey), redesign of desktop header

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — no new destinations beyond existing signed-in links; auth still gates `(app)` layout.
- **II. Mathematical Correctness**: PASS — N/A (no money math).
- **III. Expense Data Integrity**: PASS — N/A (no ledger changes).
- **IV. Verified Behavior**: PASS — Playwright (or smoke) asserts phone disclosure shows Dashboard/Households; wide viewport keeps horizontal nav and hides phone disclosure.
- **V. Simplicity**: PASS — reuse ProfileMenu interaction patterns; extract a small `PrimaryNavMenu` rather than a new nav system.

Post-design re-check: still PASS — see [research.md](./research.md), [contracts/ui-shell-nav.md](./contracts/ui-shell-nav.md).

## Project Structure

### Documentation (this feature)

```text
specs/004-mobile-navigation/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── ui-shell-nav.md
└── tasks.md             # /speckit-tasks — not created here
```

### Source Code (repository root)

```text
src/components/
├── AppShell.tsx              # Wire horizontal nav (sm+) + PrimaryNavMenu (max-sm)
├── PrimaryNavMenu.tsx        # New: disclosure for Dashboard / Households
└── ProfileMenu.tsx           # Unchanged destinations; optional close-when-sibling-opens coordination via AppShell

app/(app)/layout.tsx          # Already wraps AppShell (no change expected)

tests/e2e/
└── mobile-nav.spec.ts        # Viewport matrix: phone disclosure vs sm+ horizontal nav
```

**Structure Decision**: Keep all shell chrome under `src/components`. Extract `PrimaryNavMenu` mirroring `ProfileMenu` (toggle, panel, Escape, outside click, `aria-*`) so `AppShell` stays thin. Use Tailwind `sm:` visibility pairing: horizontal nav `hidden sm:flex`, mobile menu wrapper `sm:hidden`. Optionally shorten Add-transaction label on very small widths if crowding remains after the menu control lands.

## Complexity Tracking

> No constitution violations requiring justification.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |
