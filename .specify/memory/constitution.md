<!--
Sync Impact Report
- Version change: (unset/template) → 1.0.0
- Modified principles:
  - [PRINCIPLE_1_NAME] → I. Security First (NON-NEGOTIABLE)
  - [PRINCIPLE_2_NAME] → II. Mathematical Correctness (NON-NEGOTIABLE)
  - [PRINCIPLE_3_NAME] → III. Expense Data Integrity
  - [PRINCIPLE_4_NAME] → IV. Verified Behavior
  - [PRINCIPLE_5_NAME] → V. Simplicity
- Added sections: Application Scope; Quality Gates
- Removed sections: none (placeholders replaced)
- Templates requiring updates:
  - ✅ .specify/templates/plan-template.md
  - ✅ .specify/templates/spec-template.md
  - ✅ .specify/templates/tasks-template.md
  - ✅ .specify/templates/checklist-template.md (guidance note only)
  - N/A .specify/templates/commands/*.md (directory not present)
- Follow-up TODOs: none
-->

# Tracker Constitution

## Core Principles

### I. Security First (NON-NEGOTIABLE)

All expense data is sensitive financial information. Every feature MUST treat
confidentiality, integrity, and access control as first-class requirements.

- Authentication and authorization MUST gate all access to user expense data.
- Users MUST only read or mutate their own data unless an explicitly specified
  sharing model says otherwise.
- Secrets, credentials, and session tokens MUST never appear in client-visible
  logs, URLs, error messages, or source control.
- Input validation and output encoding MUST protect against injection and XSS
  on every trust boundary.
- Security regressions MUST block merge; "fix later" is not acceptable for
  auth, access control, or secret handling.

Rationale: An expense tracker that leaks or allows unauthorized mutation of
financial records fails its primary duty of care.

### II. Mathematical Correctness (NON-NEGOTIABLE)

All monetary amounts, totals, balances, conversions, and aggregations MUST be
exact and deterministic. Floating-point types MUST NOT be used for money.

- Amounts MUST use decimal/fixed-point (or integer minor units) with an explicit
  currency and scale.
- Rounding rules MUST be defined, documented, and applied consistently at a
  single authoritative boundary (never ad hoc in UI and again in the API).
- Totals and reports MUST reconcile: sum of parts equals the reported whole
  within the defined rounding policy.
- Currency conversions (if any) MUST preserve auditability of rate, timestamp,
  and resulting amounts.
- Any change to calculation logic MUST include tests that prove expected
  arithmetic outcomes, including edge cases (zero, negative adjustments,
  split expenses, large values, scale boundaries).

Rationale: Users trust the app to tell them what they spent. Approximate
arithmetic is a product defect, not a cosmetic issue.

### III. Expense Data Integrity

Expense records MUST remain complete, attributable, and recoverable.

- Every persisted expense MUST have a clear owner, timestamp (or effective
  date), amount, currency, and durable identity.
- Mutations that change amounts or ownership MUST be intentional, authorized,
  and either auditable or safely reversible per product rules.
- Partial writes that leave balances inconsistent MUST be prevented (atomic
  updates or equivalent transactional guarantees).
- Deletes and edits MUST not silently corrupt aggregates or orphan related
  records.

Rationale: Correct math is meaningless if the underlying ledger is incomplete
or silently altered.

### IV. Verified Behavior

Security and calculation behavior MUST be proven by automated tests before
changes ship.

- Authz boundaries and money math MUST have automated coverage for every new
  or changed code path that touches them.
- Tests for monetary logic MUST assert exact expected values, not approximate
  ranges.
- Integration or end-to-end checks MUST cover critical expense flows
  (create, edit, total, report) when those flows change.
- Tests MUST fail first when fixing a correctness or security bug, then pass
  after the fix.

Rationale: Without verification, "secure" and "correct" are unverifiable claims.

### V. Simplicity

Prefer the simplest design that preserves security and mathematical
correctness.

- Do not add speculative features, abstractions, or conversion rules that are
  not required by a specified user need.
- Complexity that touches money or auth MUST be justified in the plan's
  Complexity Tracking table.
- Prefer one clear calculation path and one clear authorization path over
  duplicated logic in UI and server.

Rationale: Extra moving parts increase the chance of security holes and
arithmetic drift.

## Application Scope

Tracker is a **web application for tracking expenses**.

- Primary deliverable is a browser-accessible product for recording, reviewing,
  and totaling personal (or explicitly scoped shared) expenses.
- Features outside expense capture, categorization, reporting, and related
  account/security concerns are out of scope unless a ratified spec adds them.
- Offline-only, native-mobile-only, or non-expense financial products (payroll,
  investing, tax filing) are out of scope unless explicitly specified later.
- Technology choices MUST support precise decimal arithmetic and secure
  session/auth patterns suitable for a web app.

## Quality Gates

Before a feature is considered done:

1. **Constitution Check** in the implementation plan passes for Security First
   and Mathematical Correctness (and other applicable principles).
2. Specs MUST call out security-sensitive surfaces and any monetary
   calculations, including rounding and currency assumptions.
3. Tasks MUST include verification work for authz and money math when those
   areas are touched (not optional polish).
4. Reviews MUST reject floating-point money, missing auth checks, and
   undocumented rounding.
5. Unjustified complexity affecting trust boundaries or calculations MUST be
   simplified or documented in Complexity Tracking.

## Governance

This constitution supersedes conflicting local habits and ad hoc decisions.
Amendments MUST update `.specify/memory/constitution.md`, bump
`CONSTITUTION_VERSION` using semantic versioning (MAJOR for incompatible
principle removals/redefinitions, MINOR for new or materially expanded
guidance, PATCH for clarifications), and set **Last Amended** to the change
date. Dependent templates and active specs/plans MUST be checked for drift in
the same change or tracked as explicit follow-ups.

All PRs and Spec Kit artifacts (spec, plan, tasks, checklists) MUST be
reviewable against these principles. When in doubt, choose the option that
better protects user financial data and exact arithmetic. Runtime guidance
lives in feature `plan.md` / `quickstart.md` files under `specs/`.

**Version**: 1.0.0 | **Ratified**: 2026-08-08 | **Last Amended**: 2026-08-08
