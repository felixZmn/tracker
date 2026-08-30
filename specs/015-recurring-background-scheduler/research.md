# Research: Recurring Background Scheduler

**Feature**: `015-recurring-background-scheduler` | **Date**: 2026-08-30

## R1 — Where to run the scheduler

**Decision**: Kubernetes `CronJob` in the existing `charts/tracker` Helm chart (enabled by default in deployed installs).

**Rationale**: Tracker already ships as a single-replica Deployment via spec 006. In-process timers (`node-cron`, `setInterval`) fail on pod restarts, horizontal scaling, and serverless sleep. A cluster-level CronJob is durable, observable (`kubectl get cronjobs`), and matches the operator’s existing deploy path.

**Alternatives considered**:
- In-process cron inside the Next.js server — rejected (restarts, multi-replica duplicate runs).
- External SaaS scheduler hitting a public URL — rejected (extra dependency, secret exposure risk).
- Separate worker Deployment with infinite loop — rejected (CronJob is simpler for daily cadence).

## R2 — How the CronJob invokes generation logic

**Decision**: CronJob pod uses the **same Tracker container image** with a one-shot Node command that `POST`s to an **internal HTTP route** on the app Service (`POST /api/internal/recurring/run-all`), authenticated with a `SCHEDULER_SECRET` bearer token shared via Kubernetes Secret and app Deployment env.

**Rationale**: Next.js standalone output does not expose server modules for a standalone CLI import path without duplicating bootstrap. An internal route reuses the existing Prisma/service stack, keeps one code path for generation, and Node 26 has native `fetch` for the CronJob container command.

**Alternatives considered**:
- Standalone `scripts/run-recurring-scheduler.mjs` importing TS services — rejected (standalone bundle does not export server modules cleanly).
- `curlimages/curl` sidecar — viable but adds a second image; same-image Node fetch is sufficient.
- User-scoped `POST /api/v1/recurring/run-due` from CronJob — rejected (wrong auth model; spec requires global run).

## R3 — Service-layer refactor

**Decision**: Extract shared per-definition/month logic from `runDueRecurring(userId)` into `processDueMonthsForDefinition(definition, now, db)`; add `runAllDueRecurring(now)` that loads all active non-deleted definitions and processes each. Remove the user-facing `run-due` API route and dashboard trigger; keep `runDueRecurring` only if integration tests need a narrow helper—or migrate tests to `runAllDueRecurring` exclusively.

**Rationale**: Spec FR-003 requires system-wide evaluation. Shared inner loop avoids drift between user-scoped and global paths (constitution V. Simplicity).

**Alternatives considered**:
- Loop `runDueRecurring` over every user id — rejected (N+1 queries, misses household visibilities incorrectly, duplicates work).
- Keep both paths indefinitely — rejected (two calculation paths violate Simplicity).

## R4 — Generation warning (FR-011)

**Decision**: Add nullable `RecurringDefinition.generationWarning` (`String?`, max ~500 chars, sanitized). Set when generation skips due to archived account/category (or other recoverable preconditions); clear (`null`) on next successful occurrence creation for that definition.

**Rationale**: Clarification session chose visible warning in settings without auto-disable. A persisted field survives scheduler runs and renders in `RecurringSettings` without new notification infrastructure.

**Alternatives considered**:
- Ephemeral in-memory only — rejected (user never sees it unless they reload during the run).
- Auto-disable definition — rejected by clarification (option C).
- Separate `RecurringGenerationFailure` table — rejected (over-engineered for v1).

## R5 — Default schedule and catch-up

**Decision**: Default CronJob schedule `0 5 * * *` (05:00 UTC daily). Catch-up lookback remains **current + previous UTC month** only (FR-006 / clarification A).

**Rationale**: Daily run satisfies FR-002; 05:00 UTC gives same-calendar-day generation for all occurrence days before most users’ morning. Tight lookback matches spec 002 FR-026 and avoids surprise retroactive floods.

**Alternatives considered**:
- Hourly schedule — out of scope per spec.
- Unlimited backfill after outage — rejected by clarification.

## R6 — Local / non-production operator trigger

**Decision**: Add `pnpm recurring:run` script (`scripts/recurring-run-dev.mjs`) that POSTs to the local internal route with `SCHEDULER_SECRET` from env, **and** document raw `curl` in quickstart. Production CronJob remains the primary path.

**Rationale**: Spec FR-008 allows operator-only manual trigger in non-production; developers need a path without Kubernetes. Script reduces copy-paste errors vs curl-only.

**Alternatives considered**:
- Require minikube for all local recurring tests — rejected (integration tests call service directly).
- curl only — kept as secondary; script added for ergonomics (task T036).

## R7 — Observability (deferred minimum)

**Decision**: Internal route returns JSON `{ createdCount, skippedCount, warningCount }`; CronJob pod logs stdout; non-zero exit on HTTP ≥400. No metrics stack in v1.

**Rationale**: Meets operational debugging without new dependencies. Full metrics/alerts out of spec scope.

**Alternatives considered**:
- Prometheus metrics — deferred (not in spec success criteria).
