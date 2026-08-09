# Implementation Plan: Helm Kubernetes Deploy & Automated Releases

**Branch**: `006-helm-k8s-deploy` | **Date**: 2026-08-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/006-helm-k8s-deploy/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Package Tracker for Kubernetes as a Helm chart (optional durable PostgreSQL, ClusterIP by default, Ingress or Gateway API when enabled), containerize the Next.js app for private ghcr.io images, and automate weekly Renovate (minor/patch auto-merge across npm, base images, Actions, and chart deps) so every relevant default-branch merge builds/pushes images and releases a new private OCI Helm chart to ghcr.io. Application auth and money math are unchanged; packaging must not weaken them.

## Technical Context

**Language/Version**: TypeScript 5.x / Node.js 22 LTS (app); Helm 3 chart templates; GitHub Actions workflows; Renovate config (JSON)

**Primary Dependencies**: Next.js 15 (`output: "standalone"`), Prisma + PostgreSQL 16, Auth.js (OIDC); Helm 3; optional chart dependency `bitnami/postgresql` (condition-gated); container registry OCI (ghcr.io); Renovate; GitHub Actions

**Storage**: PostgreSQL (bundled via chart when enabled with PVC; or operator-supplied external `DATABASE_URL`). No new application tables for this feature.

**Testing**: `helm template` / `helm lint` (+ schema validation) for chart variants; CI unit job for values mutual-exclusion rules; smoke: image build; optional kind/k3d install in CI when practical. Existing Vitest/Playwright remain for app behavior (authz/money unchanged).

**Target Platform**: Kubernetes 1.28+ (Ingress API and/or Gateway API); private packages on ghcr.io; GitHub-hosted CI

**Project Type**: Web application packaging + release automation (repo root app + new `charts/`, `Dockerfile`, `.github/workflows/`, Renovate)

**Performance Goals**: Default install reachable in-cluster within operator 15-minute path; publish images+chart to ghcr.io within ~1 hour of merge when runners are available

**Constraints**: Private ghcr.io only; Ingress and Gateway API mutually exclusive and both off by default; bundled DB disableable and durable when on; secrets via K8s/CI secrets; no consumer-cluster Renovate; majors not auto-merged; app remains OIDC-authenticated

**Scale/Scope**: Single-app chart + CI/release path for one Tracker deployment; not multi-region HA, not service mesh, not consumer auto-upgrade

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — private OCI artifacts; imagePullSecrets + DB/OIDC secrets via Secret refs; chart must not default to anonymous ledger access; CI must not log secrets; packaging does not add unauthenticated expense APIs.
- **II. Mathematical Correctness**: PASS (N/A change) — no money math changes; container/chart only run existing app.
- **III. Expense Data Integrity**: PASS — bundled Postgres uses durable PVC by default; external DB mode requires explicit connection; no automatic migrate-from-bundled-to-external data move (documented); startup runs `prisma migrate deploy` so schema matches image.
- **IV. Verified Behavior**: PASS — chart lint/template tests for exposure modes and DB enable/disable; automated tests for `/api/health` (no expense leakage) and unauthenticated expense API denial; release workflow fails if push fails; Renovate major not automerged (config assertion); path-filter negative case for FR-012a; DB restart durability check for bundled PVC; Renovate auto-merge validation step in quickstart.
- **V. Simplicity**: PASS — one chart, one Dockerfile, Renovate + release workflow; bitnami Postgres behind a condition rather than inventing a custom DB operator. Complexity Tracking empty.

Post-design re-check: still PASS — see [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md).

## Project Structure

### Documentation (this feature)

```text
specs/006-helm-k8s-deploy/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── helm-values.yaml
│   ├── oci-artifacts.md
│   └── renovate-policy.md
└── tasks.md             # /speckit-tasks — not created here
```

### Source Code (repository root)

```text
Dockerfile                         # multi-stage: deps → build → standalone runner
.dockerignore

charts/tracker/
├── Chart.yaml                     # appVersion + version; optional postgresql dependency
├── values.yaml                    # defaults: ClusterIP, postgresql.enabled=true, ingress/gateway off
├── values.schema.json             # reject dual ingress+gateway; require external DB when postgresql off
├── templates/
│   ├── _helpers.tpl
│   ├── deployment.yaml            # app; env from Secret; probes
│   ├── service.yaml               # ClusterIP
│   ├── ingress.yaml               # if ingress.enabled
│   ├── httproute.yaml             # if gateway.enabled (Gateway API)
│   ├── serviceaccount.yaml
│   ├── secret.yaml                # optional generated/referenced app secrets
│   ├── imagepullsecret.yaml       # optional; prefer existing pull secret
│   └── NOTES.txt
└── charts/                        # vendored or fetched postgresql subchart (lock)

.github/workflows/
├── ci.yml                         # lint, test, helm lint/template matrix
└── release.yml                    # on push to default branch (path filters): build/push image + package/push chart

renovate.json                      # weekly; automerge minor/patch; npm, docker, github-actions, helm

# App touchpoints
next.config.ts                     # output: "standalone"
app/api/health/route.ts            # required liveness/readiness probes (no expense data)
```

**Structure Decision**: Keep the Next.js app at repo root. Add packaging under `charts/tracker/`, root `Dockerfile`, and GitHub Actions + Renovate at repo root. Use Bitnami PostgreSQL as a **conditional** Helm dependency so operators can set `postgresql.enabled=false` and supply `externalDatabase.existingSecret` (or equivalent). Exposure is ClusterIP-only by default; `ingress.enabled` and `gateway.enabled` are mutually exclusive (**at most one**; neither is valid). Include `templates/secret.yaml` for optional app secret materialization/refs. Health endpoint is **required** for probes. Release publishes private OCI image `ghcr.io/<owner>/tracker` and chart `oci://ghcr.io/<owner>/charts/tracker`. Path filters on release MUST skip merges that do not affect app/chart/build (FR-012a).

## Complexity Tracking

> No constitution violations requiring justification.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |
