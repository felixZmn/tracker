# Feature Specification: Auto-release on merge to main

**Feature Branch**: `021-auto-release-on-main`

**Created**: 2026-12-05

**Status**: Active

**Supersedes**: [`017-automated-release-process`](../017-automated-release-process/) (manual `vX.Y.Z` tag publish)

**Input**: Fully automatic CI/CD: a merge to `main` that changes shipping paths MUST publish a new private Docker image and a matching Helm chart (pinned to that image), then create git tag `vX.Y.Z` and a GitHub Release. Version is derived from conventional commits; the git tag is the only version record in git (no bot commits to `main`).

## Clarifications

### Session 2026-12-05

- Q: How is the next version chosen? → A: **Conventional commits** since the last `vX.Y.Z` tag (`feat` → minor, `type!:` / `BREAKING CHANGE` → major, otherwise patch). Non-conventional commits (including Renovate) with shipping paths → patch.
- Q: Where does the released version live in git? → A: **Git tag only.** CI stamps `helm package --version/--app-version`; `Chart.yaml` in the tree is a `0.0.0-dev` placeholder. No bot commits to `main`.
- Q: What about Renovate? → A: Keep Renovate. Removing the Chart.yaml bump gate unblocks chart-dep PRs. Shipping-path Renovate merges produce a patch release automatically.

## User Scenarios & Testing

### User Story 1 - Merge to main publishes image and chart (Priority: P1)

As a maintainer, after I merge a shipping change to `main`, CI builds and publishes `ghcr.io/<owner>/tracker:X.Y.Z`, packages and pushes chart `X.Y.Z` with `image.tag=X.Y.Z`, then creates tag `vX.Y.Z` and a GitHub Release. I do not push tags by hand.

**Acceptance Scenarios**:

1. **Given** shipping commits since the last tag include a `feat`, **When** they reach `main`, **Then** CI publishes a minor bump (e.g. `1.2.9` → `1.3.0`) for image and chart.
2. **Given** a successful publish, **When** the packaged chart values are inspected, **Then** `image.tag` equals the published image version.
3. **Given** publish succeeded, **When** the repo is inspected, **Then** tag `vX.Y.Z` and a GitHub Release exist on that commit.

### User Story 2 - Docs-only and skip markers do not publish (Priority: P1)

As a maintainer, merges that only touch docs/specs/tests/CI config, or commits marked `[skip release]`, MUST NOT publish artifacts.

### User Story 3 - Renovate produces a patch release (Priority: P1)

As a maintainer, when Renovate's weekly minor/patch PR automerges and changes shipping paths, CI publishes a **patch** release without anyone bumping `Chart.yaml`.

### User Story 4 - Idempotent retry (Priority: P2)

Re-running the same workflow for the same version skips identical image/chart artifacts and fails if an existing artifact differs.

## Commit conventions

| Signal | Bump |
|--------|------|
| `feat:` / `feat (scope):` | minor |
| `type!:` / `BREAKING CHANGE` | major |
| Other shipping commits (incl. Renovate) | patch |
| Only non-shipping paths, or `[skip release]` | no release |

Non-shipping path prefixes: `specs/`, `*.md`, `.cursor/`, `.claude/`, `.specify/`, `tests/`, `.github/`.

## Requirements

- MUST NOT publish from `pull_request` events.
- MUST NOT rely on a separate tag-triggered workflow (tag is created last with `GITHUB_TOKEN`).
- MUST NOT cancel in-progress runs on `main`.
- MUST scope `contents: write` to the finalize job only; `packages: write` to image/chart jobs.
- MUST remove the PR Chart.yaml bump gate and the manual tag assert scripts.

## Success criteria

- Merge of a shipping feature to `main` produces a discoverable image + chart without a hand-pushed tag.
- Renovate automerge of dependency updates produces a patch release.
- Docs-only merges produce no release.
