# Research: Helm Kubernetes Deploy & Automated Releases

## Decision: Next.js standalone container

**Decision**: Set `output: "standalone"` in `next.config.ts` and use a multi-stage Dockerfile (deps → `pnpm build` → copy `.next/standalone` + static assets) running as non-root on Node 22.

**Rationale**: Smallest production image for App Router without reinventing a custom Node server; matches current Next 15 stack.

**Alternatives considered**:
- Full `node_modules` runtime image: larger, slower pulls.
- Distroless without standalone: more brittle copy rules for Next.
- BuildPacks only: less explicit control for Prisma binary and migrate step.

## Decision: Migrations on container start

**Decision**: Container entrypoint runs `prisma migrate deploy` then `node server.js` (or equivalent). Chart may also document a one-shot Job later; v1 uses startup migrate for simple installs.

**Rationale**: Image and schema stay aligned after Renovate/app merges; operators are not required to run a separate migrate tool for the happy path.

**Alternatives considered**:
- Init container only: fine, but duplicates image tooling; entrypoint is simpler for one process image.
- Manual migrate Job only: easy to forget on upgrade; rejected for default path.

## Decision: Bitnami PostgreSQL as conditional subchart

**Decision**: Add `bitnami/postgresql` as a Helm dependency with `condition: postgresql.enabled`. Default `postgresql.enabled: true` with persistence enabled (PVC). When disabled, require external DB connection via values + Secret (see contracts).

**Rationale**: Matches app’s PostgreSQL 16 usage; durable by default; disable path is a first-class Helm condition; Renovate can update the chart dependency.

**Alternatives considered**:
- Inline StatefulSet copying docker-compose: more custom YAML to maintain (auth, probes, PVC).
- Cloud-native operators (CNPG, etc.): heavier cluster prerequisites; out of scope for “simple integrated DB”.
- Always-required external DB: rejected by spec (bundled OK if disableable).

## Decision: ClusterIP default; Ingress XOR Gateway API

**Decision**: `service.type: ClusterIP` always for the app Service. `ingress.enabled` and `gateway.enabled` default `false`. `values.schema.json` (and template `fail` guards) reject both true. Ingress uses standard `networking.k8s.io/v1`; Gateway path uses `gateway.networking.k8s.io` HTTPRoute referencing operator-supplied `parentRefs`.

**Rationale**: Clarification session — no assumption of Ingress controller or Gateway in the cluster; both exposure modes supported when explicitly enabled.

**Alternatives considered**:
- Ingress on by default: fails on clusters without a controller.
- Require one exposure mode at install: blocks ClusterIP-only / port-forward workflows.

## Decision: Private ghcr.io OCI for images and charts

**Decision**: Publish image to `ghcr.io/<github_repository_owner>/tracker:<version>` and chart to `oci://ghcr.io/<github_repository_owner>/charts/tracker` with package visibility **private**. CI uses `GITHUB_TOKEN` / registry login; clusters need `imagePullSecrets` (and Helm registry login for install).

**Rationale**: Spec clarification — authenticated pull only; expense-app artifacts should not be anonymously pullable.

**Alternatives considered**:
- Public packages: simpler demos, weaker artifact privacy.
- Separate registry: out of scope (ghcr.io required).

## Decision: Release on relevant default-branch merges

**Decision**: `release.yml` runs on `push` to the default branch with path filters for app source, Prisma, Dockerfile, chart, lockfiles, and workflow/release inputs. Job: authenticate to ghcr → build/push image → bump/set chart `version` + `appVersion` → `helm package` → `helm push` OCI. Fail the job if any push fails.

**Rationale**: Clarification — Renovate auto-merge must flow into new image + chart without a manual tag step.

**Alternatives considered**:
- Tag-only releases: breaks the stated automated loop.
- Weekly batch only: delays security/dep fixes.

## Decision: Version bump strategy

**Decision**: On each release workflow run, auto-bump the **chart patch** version (semver) and set `appVersion` to the same version string; tag the image with that version and `sha-<shortsha>`. Persist the new chart version by committing is optional; prefer deriving next version from the latest OCI/git tag or a `VERSION` file updated in CI via release commit — **choose CI-readable source of truth**: Git tag `chart-vX.Y.Z` created by the release workflow after successful push (workflow pushes tag), next run reads latest tag and bumps patch.

**Rationale**: Spec allows planning to define bump rules; patch-per-relevant-merge matches continuous publish without implying breaking chart changes.

**Alternatives considered**:
- CalVer only: less familiar for Helm consumers.
- semantic-release conventional commits: heavier; Renovate commits may not map cleanly without extra config.

## Decision: Renovate coverage and automerge

**Decision**: Root `renovate.json` with weekly schedule; enable npm, dockerfile, github-actions, and helm/`helm-values` managers as applicable; pack all minor/patch (including non-major security) into one PR and `automergeType`/`platformAutomerge` when status checks pass; majors require PR review (no automerge, not grouped).

**Rationale**: Clarification — broad dependency surface with safe auto-merge policy.

**Alternatives considered**:
- npm-only Renovate: leaves base images/Actions/chart deps stale.
- Automerge majors: rejected by spec.

## Decision: Minimal health endpoint for probes

**Decision**: Add a required lightweight unauthenticated `GET /api/health` (or `/api/healthz`) that returns 200 when the process can serve HTTP; readiness may optionally check DB connectivity with a short timeout. Do **not** expose expense data. Automated tests MUST prove no ledger leakage and that expense APIs remain unauthenticated-denied.

**Rationale**: Kubernetes probes need a stable path; constitution IV / SR-003 require verification for the new unauthenticated surface.

**Alternatives considered**:
- Probe `/` only: may redirect through auth middleware unpredictably.
- No probes: poorer failure detection; rejected for chart quality.
- Optional health route: rejected after analysis — probes need a stable contract.

## Decision: Chart verification without full cluster in every PR

**Decision**: PR CI runs `helm lint`, `helm template` matrix (defaults; ingress; gateway; external DB; dual-enable expect fail), and Dockerfile build (load locally, no push). Full kind install is optional/nightly if flaky on runners.

**Rationale**: Fast feedback on values/schema; constitution Verified Behavior without requiring a permanent cluster.

**Alternatives considered**:
- Only document manual install: insufficient automation.
- Mandatory kind on every PR: slower, more brittle early on.
