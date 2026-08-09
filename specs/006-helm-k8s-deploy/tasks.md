# Tasks: Helm Kubernetes Deploy & Automated Releases

**Input**: Design documents from `/specs/006-helm-k8s-deploy/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Tests**: No new money-math paths. Chart verification is mandatory: `helm lint` / `helm template` matrix (defaults, Ingress, Gateway, external DB, dual-exposure reject, FR-012a path-filter review). **Auth packaging checks are mandatory** (constitution IV / SR-003 / SC-006): `/api/health` must not expose expense data; unauthenticated expense APIs must remain denied. Bundled DB restart durability (SC-003a) and Renovate policy/auto-merge validation (SC-004) are required. Existing `pnpm test:unit` must stay green.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- Single project at repository root: `app/`, `charts/tracker/`, `Dockerfile`, `.github/workflows/`, `tests/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Scaffold packaging directories and ignore rules aligned with plan.md

- [X] T001 Create Helm chart skeleton directories and stub files `charts/tracker/Chart.yaml`, `charts/tracker/values.yaml`, `charts/tracker/templates/_helpers.tpl` per plan structure
- [X] T002 [P] Add root `.dockerignore` excluding `node_modules`, `.git`, `.env`, `tests`, `specs`, and other non-runtime paths
- [X] T003 [P] Add `charts/tracker/.helmignore` excluding `*.md` drafts and local override values if needed

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Runnable container image + minimal chart that deploys app + optional bundled Postgres on ClusterIP (no Ingress/Gateway yet), with auth-safe health probes

**⚠️ CRITICAL**: No user-story exposure/automation work until the image builds, health/auth tests pass, and the base chart templates render

- [X] T004 Enable Next.js `output: "standalone"` in `next.config.ts`
- [X] T005 [P] Add unauthenticated liveness endpoint `app/api/health/route.ts` returning 200 without expense/ledger fields (probe target per contracts)
- [X] T006 [P] Add automated tests in `tests/unit/health.test.ts` and `tests/integration/packaging-authz.test.ts` (or equivalent) proving: (1) `GET /api/health` response body contains no expense/transaction/account ledger payloads; (2) unauthenticated requests to a representative expense API route are denied (401/403) — covers SR-003 / SC-006
- [X] T007 Add multi-stage `Dockerfile` (Node 22, pnpm, Prisma generate/build, copy standalone + static + prisma) and entrypoint script `scripts/docker-entrypoint.sh` that runs `prisma migrate deploy` then starts the server
- [X] T008 Define `charts/tracker/Chart.yaml` with chart name `tracker`, semver `version`/`appVersion`, and conditional Bitnami PostgreSQL dependency (`condition: postgresql.enabled`)
- [X] T009 Fill `charts/tracker/values.yaml` defaults from `specs/006-helm-k8s-deploy/contracts/helm-values.yaml` (ClusterIP, `postgresql.enabled: true` with persistence, `ingress.enabled`/`gateway.enabled` false, secret-oriented app/DB knobs, no real credentials)
- [X] T010 Add `charts/tracker/values.schema.json` enforcing types for core flags and rejecting `ingress.enabled && gateway.enabled` (at most one exposure mode; neither allowed)
- [X] T011 Implement `charts/tracker/templates/secret.yaml` for optional app secret materialization and/or documented `existingSecret` key refs (AUTH_*, OIDC, DB) with no plaintext real credentials
- [X] T012 Implement base templates `charts/tracker/templates/serviceaccount.yaml`, `charts/tracker/templates/service.yaml` (ClusterIP), `charts/tracker/templates/deployment.yaml` (image, env from secrets, probes to `/api/health`, `imagePullSecrets`), and helpers in `charts/tracker/templates/_helpers.tpl`
- [X] T013 Wire bundled Postgres: `helm dependency update charts/tracker` and compose app `DATABASE_URL` from subchart service when `postgresql.enabled` is true (Deployment env in `charts/tracker/templates/deployment.yaml` using `charts/tracker/templates/secret.yaml` as needed)
- [X] T014 Add `charts/tracker/templates/NOTES.txt` covering default ClusterIP access (port-forward), secret requirements, and pointer to enabling Ingress or Gateway later

**Checkpoint**: `docker build` succeeds; T006 tests green; `helm dependency update && helm lint charts/tracker && helm template test charts/tracker` renders Deployment + Service + Secret hooks + postgresql resources and no Ingress/HTTPRoute

---

## Phase 3: User Story 1 - Install via Helm with Ingress or Gateway API (Priority: P1) 🎯 MVP

**Goal**: Operators can install with defaults (ClusterIP + bundled DB) and optionally enable Ingress **or** Gateway API exposure; upgrades use chart versions.

**Independent Test**: Template/install defaults → no Ingress/HTTPRoute; `--set ingress.enabled=true` → Ingress; `--set gateway.enabled=true` + parentRefs → HTTPRoute; dual enable fails; app Service remains ClusterIP; upgrade path documented and smoke-checked in quickstart.

### Tests for User Story 1 (chart verification) ⚠️

- [X] T015 [P] [US1] Add chart verification script `tests/chart/helm-template-matrix.sh` (or `tests/chart/helm-template-matrix.test.ts` invoking helm) covering defaults (no Ingress/HTTPRoute), ingress-only, gateway-only, and dual-enable must fail — aligned with `specs/006-helm-k8s-deploy/quickstart.md`

### Implementation for User Story 1

- [X] T016 [P] [US1] Implement `charts/tracker/templates/ingress.yaml` gated by `ingress.enabled` (hosts, paths, tls, className, annotations per values contract)
- [X] T017 [P] [US1] Implement `charts/tracker/templates/httproute.yaml` gated by `gateway.enabled` (parentRefs, hostnames per values contract)
- [X] T018 [US1] Add optional `charts/tracker/templates/imagepullsecret.yaml` (or document-only existing secret) so private ghcr pulls work via `imagePullSecrets` in `charts/tracker/values.yaml` / Deployment
- [X] T019 [US1] Complete dual-exposure guards in `charts/tracker/values.schema.json` **and** template `fail` so Ingress+Gateway cannot render; keep neither-enabled as valid ClusterIP-only mode (implements FR-004 / FR-004a)
- [X] T020 [US1] Expand `charts/tracker/templates/NOTES.txt` with Ingress vs Gateway enable examples and `helm upgrade` from OCI chart guidance
- [X] T021 [US1] Add helm upgrade smoke steps to `specs/006-helm-k8s-deploy/quickstart.md` (template or cluster: install → upgrade to newer chart version without full reinstall) covering US1 acceptance scenario 4

**Checkpoint**: US1 matrix in T015 passes; MVP install path is ClusterIP + bundled DB with optional single exposure mode; upgrade smoke documented

---

## Phase 4: User Story 2 - Disable Bundled DB / Use External Database (Priority: P1)

**Goal**: Operators can set `postgresql.enabled=false`, supply external DB secret, and get no bundled DB workload; missing secret fails clearly; bundled mode stays durable across pod restarts.

**Independent Test**: `helm template` with postgresql disabled + `externalDatabase.existingSecret` → no postgresql templates; without secret → fail; defaults keep persistence-enabled postgresql; restart durability check passes (SC-003a).

### Tests for User Story 2

- [X] T022 [P] [US2] Extend `tests/chart/helm-template-matrix.sh` (or equivalent) for external-DB success (no postgresql workload) and external-DB missing-secret failure cases from quickstart.md
- [X] T023 [US2] Add bundled-DB restart durability verification in `tests/chart/db-restart-check.md` (procedure) and a runnable helper `tests/chart/db-restart-check.sh` (kind/k3d or documented kubectl steps: write data or migrate, delete postgres pod, assert data remains) — SC-003a

### Implementation for User Story 2

- [X] T024 [US2] Ensure Bitnami `postgresql.primary.persistence.enabled: true` (and size) defaults in `charts/tracker/values.yaml`; document PVC / uninstall data implications in `charts/tracker/templates/NOTES.txt` and `charts/tracker/README.md`
- [X] T025 [US2] Implement external DB wiring in `charts/tracker/templates/deployment.yaml` / `charts/tracker/templates/secret.yaml`: when `postgresql.enabled=false`, require `externalDatabase.existingSecret` (+ key) and set `DATABASE_URL` from that secret; when enabled, do not require external secret
- [X] T026 [US2] Update `charts/tracker/values.schema.json` so `postgresql.enabled=false` without usable external secret reference is invalid
- [X] T027 [US2] Document in `charts/tracker/README.md` that switching bundled ↔ external does **not** auto-migrate data (edge case from spec)

**Checkpoint**: US2 template cases pass; durable bundled default and disableable external path both work; SC-003a procedure exists

---

## Phase 5: User Story 3 - Renovate + Image/Chart Publish to ghcr.io (Priority: P2)

**Goal**: Weekly Renovate (npm, base images, Actions, Helm deps) auto-merges minor/patch; relevant default-branch merges build/push private image and OCI chart to ghcr.io; unrelated merges are not required to publish.

**Independent Test**: `renovate.json` matches `contracts/renovate-policy.md`; CI runs helm matrix + image build on PR; release workflow path-filtered on default branch pushes image+chart; majors not automerged; docs-only paths excluded from release (FR-012a); Renovate auto-merge validation step recorded (SC-004).

### Tests for User Story 3

- [X] T028 [P] [US3] Add assertion test `tests/chart/renovate-policy.test.ts` (or script) that `renovate.json` schedules weekly, enables required managers, automerges minor/patch only, and does **not** automerge majors — per `specs/006-helm-k8s-deploy/contracts/renovate-policy.md`
- [X] T029 [P] [US3] Add FR-012a negative-path check in `tests/chart/release-path-filters.test.ts` (or script) asserting `.github/workflows/release.yml` path filters include app/chart/build inputs and **exclude** docs-only paths such as `specs/**`, `*.md` at repo root, and `docs/**` (when present) so non-affecting merges are not required to publish

### Implementation for User Story 3

- [X] T030 [US3] Create root `renovate.json` covering npm, Dockerfile/base images, github-actions, and Helm chart dependencies with weekly schedule and minor/patch automerge when checks pass
- [X] T031 [P] [US3] Add `.github/workflows/ci.yml` running `pnpm lint`, `pnpm test:unit`, packaging authz/health tests, `helm lint`/`helm dependency update`, chart template matrix (T015/T022), and `docker build` (no push) on pull requests
- [X] T032 [US3] Add `.github/workflows/release.yml` on default-branch push with path filters (app, prisma, Dockerfile, charts, lockfiles, workflows — **not** specs/docs-only): login to ghcr.io, build/push private `ghcr.io/<owner>/tracker:<semver>` (+ `sha-<short>`), bump chart patch version/`appVersion`, `helm package` + `helm push` to `oci://ghcr.io/<owner>/charts/tracker`, fail job if any push fails; optionally tag `chart-vX.Y.Z`
- [X] T033 [US3] Align chart image repository default in `charts/tracker/values.yaml` / helpers with `specs/006-helm-k8s-deploy/contracts/oci-artifacts.md` (private packages; document `helm registry login` + package visibility settings)
- [X] T034 [US3] Ensure release workflow (or repo settings docs in `charts/tracker/README.md`) states packages must remain **private** and CI never echoes registry tokens or DB secrets
- [X] T035 [US3] Add SC-004 Renovate auto-merge validation steps to `specs/006-helm-k8s-deploy/quickstart.md` (config review + simulated or documented verification that a green minor/patch PR would auto-merge)

**Checkpoint**: Automation contracts satisfied; merge-to-ghcr path is defined and CI-guarded; FR-012a and SC-004 checks exist

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Operator docs and end-to-end validation of quickstart

- [X] T036 [P] Add operator deploy section to root `README.md` (private OCI pull, values pointers, ClusterIP port-forward, Ingress/Gateway, external DB)
- [X] T037 [P] Complete `charts/tracker/README.md` with value tables linking to `specs/006-helm-k8s-deploy/contracts/helm-values.yaml`
- [X] T038 Run full validation from `specs/006-helm-k8s-deploy/quickstart.md` (template matrix, local image build, health/authz tests, upgrade smoke, Renovate policy + SC-004 steps, FR-012a path-filter check, DB restart procedure when a cluster is available) and fix any gaps
- [X] T039 Confirm existing `pnpm test:unit` plus new packaging authz/health tests still pass (no money/auth regressions from packaging touchpoints)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Setup — **BLOCKS** all user stories
- **User Story 1 (Phase 3)**: Depends on Foundational — MVP chart install + exposure + upgrade smoke docs
- **User Story 2 (Phase 4)**: Depends on Foundational; practically after US1 chart base (extends same templates/schema/tests)
- **User Story 3 (Phase 5)**: Depends on Foundational + chart/image from US1; Renovate/CI stubs can partially parallelize with US2
- **Polish (Phase 6)**: After desired stories complete

### User Story Dependencies

- **User Story 1 (P1)**: After Phase 2 — no dependency on US2/US3
- **User Story 2 (P1)**: After Phase 2 — extends chart DB/values; independently testable via template matrix + restart check
- **User Story 3 (P2)**: Needs releasable image+chart (US1 foundation); can partially parallelize with US2

### Within Each User Story

- Health/authz tests (T006) before relying on probes in Deployment
- Chart tests (matrix) should fail/reject dual mode before templates claim success
- T028 (Renovate policy test) after T030 (`renovate.json`); T029 after T032 (`release.yml`) or in parallel once workflow draft exists
- US3: release path filters must satisfy T029

### Parallel Opportunities

- T002/T003 in Setup
- T005/T006 parallel after route exists (write failing tests alongside implementation)
- T016/T017 Ingress and HTTPRoute templates in parallel
- T028 parallel with T031 once `renovate.json` exists
- T036/T037 docs in parallel during Polish

---

## Parallel Example: User Story 1

```bash
# After Foundational checkpoint:
Task: "T015 Add chart verification script tests/chart/helm-template-matrix.sh"
Task: "T016 Implement charts/tracker/templates/ingress.yaml"
Task: "T017 Implement charts/tracker/templates/httproute.yaml"
# Then:
Task: "T019 Complete dual-exposure guards in values.schema.json and templates"
Task: "T020 Expand NOTES.txt with Ingress/Gateway examples"
Task: "T021 Add helm upgrade smoke steps to quickstart.md"
```

---

## Parallel Example: User Story 3

```bash
Task: "T030 Create renovate.json"
Task: "T031 Add .github/workflows/ci.yml"   # after matrix script exists
Task: "T028 Assert renovate policy in tests/chart/renovate-policy.test.ts"
# Then:
Task: "T032 Add .github/workflows/release.yml"
Task: "T029 Assert FR-012a path filters in tests/chart/release-path-filters.test.ts"
Task: "T035 Add SC-004 Renovate validation to quickstart.md"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (image + health/authz tests + base chart + bundled DB + ClusterIP)
3. Complete Phase 3: Ingress/Gateway + template matrix + upgrade smoke docs
4. **STOP and VALIDATE**: quickstart sections for defaults/exposure/upgrade
5. Demo via `helm template` / optional cluster port-forward

### Incremental Delivery

1. Setup + Foundational → container + base chart + auth packaging tests
2. US1 → exposure modes (MVP operator install story)
3. US2 → external DB / disable bundled + restart durability check
4. US3 → Renovate + private ghcr release loop + FR-012a/SC-004
5. Polish → README + full quickstart

### Parallel Team Strategy

1. Team completes Setup + Foundational together
2. Then:
   - Developer A: US1 exposure templates + matrix
   - Developer B: US2 external DB schema/wiring + restart check
   - Developer C: US3 Renovate/CI stubs (release after image/chart ready)

---

## Notes

- [P] tasks = different files, no incomplete-task dependencies
- [Story] label maps to US1/US2/US3 from spec.md
- Consumer-cluster Renovate auto-upgrade remains out of scope
- Packages on ghcr.io must be private
- Remediation 2026-08-09: closed analyze findings C1, G1–G3, I1–I2, U1 (medium+)
- Commit after each task or logical group
- Avoid putting real secrets in `values.yaml` or workflow logs
