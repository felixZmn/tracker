# Implementation Plan: Automated Release Process

**Branch**: `017-automated-release-process` | **Date**: 2026-09-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/017-automated-release-process/spec.md`

## Summary

Replace the two-tag publish path (`vX.Y.Z` image, `chart-X.Y.Z` chart) with **one version tag** `vX.Y.Z` on the **current default-branch tip**. After existing CI tests and image build, that tag publishes **both** `ghcr.io/<owner>/tracker:X.Y.Z` and OCI chart `oci://ghcr.io/<owner>/charts/tracker:X.Y.Z`, with `Chart.yaml` `version` and `appVersion` both equal to `X.Y.Z`. PRs that touch chart sources must bump both Chart.yaml fields; app/Renovate PRs need not. Retries of the same tag are **idempotent**. Destinations and install contract stay private ghcr.io. Application auth and money math are unchanged.

## Technical Context

**Language/Version**: TypeScript 5.x / Node.js 26 LTS (existing app CI); Bash for release/chart gates; Helm 3.x (CI already pins v4.2.4 installer); GitHub Actions

**Primary Dependencies**: Existing Next.js 15 standalone image (`Dockerfile`); Helm chart `charts/tracker`; `docker/build-push-action`; `azure/setup-helm`; private ghcr.io packages via `GITHUB_TOKEN`

**Storage**: N/A for new app data. Artifacts: private OCI image + Helm chart on ghcr.io (same coords as 006)

**Testing**: Vitest workflow/policy tests (extend `tests/chart/tag-driven-release.test.ts`; add `tests/chart/tag-tip-gate.test.ts` and `tests/chart/chart-values-secrets.test.ts`); fixture tests for Bash gates (`Chart.yaml` match, default-branch tip, chart-path bump); keep existing helm-template matrix, packaging-authz, image smoke on non-tag CI. No new money-math or expense-API tests (untouched)

**Target Platform**: GitHub-hosted CI; private ghcr.io; consuming cluster installs the published chart (out of repo)

**Project Type**: Release automation on existing fullstack repo (workflows, scripts, chart docs, packaging tests)

**Performance Goals**: Maintainer active effort for a release stays under 2 minutes (tag push). Publish completes in the normal Actions window (same order of magnitude as today’s image job)

**Constraints**: Strict `vX.Y.Z` only (no prerelease tags); no auto-publish on merge; no `chart-*` tags; private packages; no secret echo; newly pushed tags must be default-branch tip (`main`/`master`); retries skip the tip check; do not overwrite a different artifact at `X.Y.Z`

**Scale/Scope**: One app image + one chart; one CI workflow; remove `chart-release.yml`; no consumer-repo or cluster auto-upgrade

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — publish remains trusted CI + maintainer tags only; unmerged/stale commits cannot publish (tip gate); `ci.yml` never publishes on `pull_request`; packages stay private; `GITHUB_TOKEN` / registry login must not be logged; committed chart defaults must not contain real DB/OIDC secrets; packaging-authz and OIDC expense access unchanged (existing tests still run on tag CI).
- **II. Mathematical Correctness**: PASS (N/A) — no money representation or calculation changes.
- **III. Expense Data Integrity**: PASS (N/A) — no ledger/schema mutation; image still runs existing `prisma migrate deploy` entrypoint.
- **IV. Verified Behavior**: PASS — automated tests for workflow shape (including no publish on `pull_request`), Chart.yaml/tag gates, chart-path bump policy, committed chart-values secrets, and idempotent skip/fail rules; existing helm matrix + packaging-authz remain on CI.
- **V. Simplicity**: PASS — one tag, one workflow, delete the second chart workflow; reuse image helper fallback to `appVersion`; no new registry or chart.

Post-design re-check: PASS — see [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md).

## Project Structure

### Documentation (this feature)

```text
specs/017-automated-release-process/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── oci-artifacts.md          # supersedes 006 dual-tag contract
│   └── chart-yaml-gate.md        # PR + tag validation rules
└── tasks.md                      # /speckit-tasks — not created here
```

### Source Code (repository root)

```text
.github/workflows/ci.yml                    # PR/branch: test+image build; tag vX.Y.Z: push image + chart
# DELETE .github/workflows/chart-release.yml

scripts/assert-release-tag.sh               # vX.Y.Z == Chart.yaml version == appVersion
scripts/assert-tag-is-default-head.sh       # newly pushed tag == origin/main|master tip
scripts/assert-chart-yaml-bumped.sh         # PR: chart path changes require Chart.yaml field bump
scripts/parse-git-tag.sh                    # same vX.Y.Z-only rule as assert-release-tag.sh, or delete if unused
scripts/assert-chart-tag-version.sh         # delete — replaced by assert-release-tag.sh

charts/tracker/Chart.yaml                   # version + appVersion kept equal at ship time
charts/tracker/values.yaml                  # published package: image.tag set to X.Y.Z
charts/tracker/templates/NOTES.txt          # drop dual-tag wording
charts/tracker/README.md                    # single-tag release steps
README.md                                   # same

tests/chart/helm-template-matrix.sh         # lock default image.tag empty → AppVersion
tests/chart/tag-driven-release.test.ts      # rewrite: unified v* publish, no chart-release.yml, no PR publish
tests/chart/chart-yaml-gate.test.ts         # fixtures for bump + tag match (assert-release-tag.sh)
tests/chart/tag-tip-gate.test.ts            # fixtures for assert-tag-is-default-head.sh
tests/chart/chart-values-secrets.test.ts    # committed values.yaml: no real DB/OIDC/dockerconfig secrets
tests/integration/packaging-authz.test.ts   # unchanged, still in tag CI
```

**Structure Decision**: Keep the Next.js app at repo root. All work is packaging/CI: extend `ci.yml`, add/replace Bash gates under `scripts/`, update Helm docs/NOTES, replace the 006 dual-tag tests. No new application routes or Prisma models.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

No constitution violations. Idempotent digest/OCI existence checks are required by FR-015a (retry without overwrite), not speculative layering.
